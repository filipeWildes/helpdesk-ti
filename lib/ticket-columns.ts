import { getDb } from "./db";
import type { Role, UserRow } from "./types";

export interface TicketColumn {
  key: string;
  label: string;
  /** SLA é informação restrita aos administradores. */
  adminOnly?: boolean;
  /** Solicitante só vê os próprios chamados, então a coluna é redundante. */
  hideForRequester?: boolean;
}

/** Catálogo das colunas da listagem, na ordem em que aparecem na tabela. */
export const TICKET_COLUMNS: TicketColumn[] = [
  { key: "status", label: "Status" },
  { key: "priority", label: "Prioridade" },
  { key: "sla", label: "SLA", adminOnly: true },
  { key: "assignee", label: "Responsável" },
  { key: "requester", label: "Solicitante", hideForRequester: true },
  { key: "channel", label: "Canal", hideForRequester: true },
  { key: "sector", label: "Setor" },
  { key: "team", label: "Fila" },
  { key: "updated", label: "Atualizado" },
];

const DEFAULTS: Record<Role, string[]> = {
  admin: ["status", "priority", "sla", "assignee", "requester", "channel", "sector", "team", "updated"],
  agente: ["status", "priority", "assignee", "requester", "channel", "sector", "team", "updated"],
  solicitante: ["status", "priority", "assignee", "sector", "team", "updated"],
};

/** Colunas que o papel pode ver, independente da preferência salva. */
export function availableColumns(role: Role): TicketColumn[] {
  return TICKET_COLUMNS.filter(
    (column) =>
      (!column.adminOnly || role === "admin") &&
      (!column.hideForRequester || role !== "solicitante"),
  );
}

/**
 * Colunas visíveis para o usuário: preferência salva (apenas chaves válidas para o papel)
 * ou o padrão do papel quando ainda não há preferência.
 */
export function getTicketColumns(user: Pick<UserRow, "id" | "role">): string[] {
  const available = availableColumns(user.role);
  const valid = new Set(available.map((column) => column.key));

  const rows = getDb()
    .prepare(
      "SELECT column_key, visible FROM ticket_column_prefs WHERE user_id = ? ORDER BY position",
    )
    .all(user.id) as Array<{ column_key: string; visible: number }>;

  if (!rows.length) return DEFAULTS[user.role].filter((key) => valid.has(key));

  return rows
    .filter((row) => row.visible === 1 && valid.has(row.column_key))
    .map((row) => row.column_key);
}
