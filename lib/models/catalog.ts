/**
 * Consultas de catálogo: filas, setores, usuários e opções do formulário.
 *
 * Camada Model — ver ARQUITETURA.md.
 */

import { getDb } from "../db";
import {
  type BranchRow,
  type CityRow,
  type FormOption,
  type SectorRow,
  type TeamRow,
  type UserRow,
} from "../types";

export function listTeams(): TeamRow[] {
  return getDb()
    .prepare("SELECT * FROM teams ORDER BY name")
    .all() as unknown as TeamRow[];
}

export function listCategories(): Array<{ id: number; name: string; team_id: number | null }> {
  return getDb()
    .prepare("SELECT id, name, team_id FROM categories ORDER BY name")
    .all() as unknown as Array<{ id: number; name: string; team_id: number | null }>;
}

/** Itens configuráveis do formulário de chamado. Prioridades vêm da menor para a maior urgência. */

export function listFormOptions(kind: FormOption["kind"]): FormOption[] {
  return getDb()
    .prepare(
      `SELECT * FROM form_options WHERE kind = ?
        ORDER BY CASE WHEN kind = 'prioridade' THEN factor END ASC, name`,
    )
    .all(kind) as unknown as FormOption[];
}

export function listChannels(): FormOption[] {
  return listFormOptions("canal");
}

export function listPriorities(): FormOption[] {
  return listFormOptions("prioridade");
}

export function findFormOption(
  kind: FormOption["kind"],
  slug: string,
): FormOption | undefined {
  return getDb()
    .prepare("SELECT * FROM form_options WHERE kind = ? AND lower(slug) = lower(?)")
    .get(kind, slug) as unknown as FormOption | undefined;
}

/** Rótulo de um item já gravado no chamado; se o item foi excluído, mostra o próprio código. */

export function optionName(kind: FormOption["kind"], slug: string): string {
  return findFormOption(kind, slug)?.name ?? slug;
}

const USER_SELECT = `
  SELECT u.id, u.name, u.login, u.email, u.sector_id, u.role, u.is_primary,
         u.team_id, u.photo_path, u.dashboard_mode, u.active, u.created_at,
         u.branch_id, b.name AS branch_name,
         s.name AS sector_name
    FROM users u
    LEFT JOIN sectors s ON s.id = u.sector_id
    LEFT JOIN branches b ON b.id = u.branch_id
`;

export function listCities(): CityRow[] {
  return getDb()
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM branches b WHERE b.city_id = c.id) AS branches_count
         FROM cities c
        ORDER BY c.name`,
    )
    .all() as unknown as CityRow[];
}

/** Filiais com a cidade, os técnicos responsáveis e a quantidade de usuários e chamados. */
export function listBranches(): BranchRow[] {
  const rows = getDb()
    .prepare(
      `SELECT b.*, c.name AS city_name, c.state AS city_state, t.name AS technician_name,
              (SELECT COUNT(DISTINCT u.id) FROM users u
                        LEFT JOIN user_branches ub ON ub.user_id = u.id
                       WHERE u.branch_id = b.id OR ub.branch_id = b.id) AS users_count,
              (SELECT COUNT(*) FROM tickets tk WHERE tk.branch_id = b.id) AS tickets_count
         FROM branches b
         JOIN cities c ON c.id = b.city_id
         LEFT JOIN users t ON t.id = b.technician_id
        ORDER BY b.id`,
    )
    .all() as unknown as BranchRow[];

  const links = getDb()
    .prepare(
      `SELECT bt.branch_id, bt.user_id, u.name
         FROM branch_technicians bt
         JOIN users u ON u.id = bt.user_id
        ORDER BY bt.position, bt.branch_id, u.name`,
    )
    .all() as Array<{ branch_id: number; user_id: number; name: string }>;

  const byBranch = new Map<number, Array<{ id: number; name: string }>>();
  for (const link of links) {
    const list = byBranch.get(link.branch_id) ?? [];
    list.push({ id: link.user_id, name: link.name });
    byBranch.set(link.branch_id, list);
  }

  return rows.map((row) => {
    const listed = byBranch.get(row.id) ?? [];
    // Filiais antigas (sem vínculos na tabela) continuam mostrando o técnico principal.
    const technicians =
      listed.length > 0
        ? listed
        : row.technician_id && row.technician_name
          ? [{ id: row.technician_id, name: row.technician_name }]
          : [];
    return {
      ...row,
      technician_ids: technicians.map((technician) => technician.id),
      technician_names: technicians.length
        ? technicians.map((technician) => technician.name).join(" · ")
        : null,
    };
  });
}

export function listSectors(): SectorRow[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*, b.name AS branch_name,
              (SELECT COUNT(*) FROM users u WHERE u.sector_id = s.id) AS users_count
         FROM sectors s
         LEFT JOIN branches b ON b.id = s.branch_id
        ORDER BY s.name`,
    )
    .all() as unknown as SectorRow[];

  const links = db
    .prepare(
      `SELECT sb.sector_id, sb.branch_id, b.name
         FROM sector_branches sb
         JOIN branches b ON b.id = sb.branch_id
        ORDER BY b.name`,
    )
    .all() as Array<{ sector_id: number; branch_id: number; name: string }>;

  const bySector = new Map<number, Array<{ id: number; name: string }>>();
  for (const link of links) {
    const list = bySector.get(link.sector_id) ?? [];
    list.push({ id: link.branch_id, name: link.name });
    bySector.set(link.sector_id, list);
  }

  return rows.map((row) => {
    const listed = bySector.get(row.id) ?? [];
    // Setores antigos (sem vínculos na tabela) continuam mostrando a filial principal.
    const sectorBranches =
      listed.length > 0
        ? listed
        : row.branch_id && row.branch_name
          ? [{ id: row.branch_id, name: row.branch_name }]
          : [];
    // A filial principal (a primeira escolhida no cadastro) vem sempre no topo da lista.
    const primary = sectorBranches.find((branch) => branch.id === row.branch_id);
    const ordered = primary
      ? [primary, ...sectorBranches.filter((branch) => branch.id !== primary.id)]
      : sectorBranches;
    return {
      ...row,
      branch_ids: ordered.map((branch) => branch.id),
      branch_names: ordered.length
        ? ordered.map((branch) => branch.name).join(" · ")
        : null,
    };
  });
}

/**
 * Acrescenta as filiais de cada usuário (`user_branches`), com a principal
 * (`users.branch_id`) no topo. Contas antigas, sem vínculos, mostram a filial principal.
 */
function withUserBranches(rows: UserRow[]): UserRow[] {
  if (!rows.length) return rows;
  const links = getDb()
    .prepare(
      `SELECT ub.user_id, ub.branch_id, b.name
         FROM user_branches ub
         JOIN branches b ON b.id = ub.branch_id
        ORDER BY b.name`,
    )
    .all() as Array<{ user_id: number; branch_id: number; name: string }>;

  const byUser = new Map<number, Array<{ id: number; name: string }>>();
  for (const link of links) {
    const list = byUser.get(link.user_id) ?? [];
    list.push({ id: link.branch_id, name: link.name });
    byUser.set(link.user_id, list);
  }

  return rows.map((row) => {
    const listed = byUser.get(row.id) ?? [];
    const found =
      listed.length > 0
        ? listed
        : row.branch_id && row.branch_name
          ? [{ id: row.branch_id, name: row.branch_name }]
          : [];
    const primary = found.find((branch) => branch.id === row.branch_id);
    const ordered = primary ? [primary, ...found.filter((branch) => branch.id !== primary.id)] : found;
    return {
      ...row,
      branch_ids: ordered.map((branch) => branch.id),
      branch_names: ordered.length ? ordered.map((branch) => branch.name).join(" · ") : null,
    };
  });
}

export function listStaff(): UserRow[] {
  return withUserBranches(
    getDb()
      .prepare(`${USER_SELECT} WHERE u.role IN ('admin','agente') AND u.active = 1 ORDER BY u.name`)
      .all() as unknown as UserRow[],
  );
}

export function listUsers(): UserRow[] {
  return withUserBranches(
    getDb()
      .prepare(`${USER_SELECT} ORDER BY u.active DESC, u.name`)
      .all() as unknown as UserRow[],
  );
}

export function listActiveRequesters(): UserRow[] {
  return withUserBranches(
    getDb()
      .prepare(`${USER_SELECT} WHERE u.role = 'solicitante' AND u.active = 1 ORDER BY u.name`)
      .all() as unknown as UserRow[],
  );
}
