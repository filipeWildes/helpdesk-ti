"use server";

/**
 * Ações de setores.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "../auth";
import { canAccessBranch } from "../branch-scope";
import type { UserRow } from "../types";
import { getDb } from "../db";
import { logActivity } from "../activity";

type Db = ReturnType<typeof getDb>;

/**
 * Filiais marcadas no formulário. O campo `branch_id` se repete quando o setor pertence a
 * mais de uma filial; a primeira da lista é a principal do setor.
 */
function sectorBranches(db: Db, formData: FormData): Array<{ id: number; name: string }> {
  const ids: number[] = [];
  for (const value of formData.getAll("branch_id")) {
    const id = Number(value ?? 0) || 0;
    if (id && !ids.includes(id)) ids.push(id);
  }
  if (!ids.length) return [];
  const rows = db
    .prepare(
      `SELECT id, name FROM branches WHERE id IN (${ids.map(() => "?").join(",")})`,
    )
    .all(...ids) as Array<{ id: number; name: string }>;
  return ids
    .map((id) => rows.find((row) => row.id === id))
    .filter((row): row is { id: number; name: string } => Boolean(row));
}

/** Filiais já vinculadas ao setor (com a filial principal como reserva legada). */
function sectorBranchIds(db: Db, sectorId: number): number[] {
  const links = db
    .prepare("SELECT branch_id FROM sector_branches WHERE sector_id = ? ORDER BY branch_id")
    .all(sectorId) as Array<{ branch_id: number }>;
  if (links.length) return links.map((link) => link.branch_id);
  const row = db.prepare("SELECT branch_id FROM sectors WHERE id = ?").get(sectorId) as
    | { branch_id: number | null }
    | undefined;
  return row?.branch_id ? [row.branch_id] : [];
}

/** Regrava os vínculos do setor com as filiais escolhidas. */
function saveSectorBranches(db: Db, sectorId: number, branchIds: number[]): void {
  db.prepare("DELETE FROM sector_branches WHERE sector_id = ?").run(sectorId);
  const insert = db.prepare(
    "INSERT OR IGNORE INTO sector_branches (sector_id, branch_id) VALUES (?, ?)",
  );
  for (const branchId of branchIds) insert.run(sectorId, branchId);
}

/** Técnico só mexe em setores das filiais pelas quais responde. */
function ensureSectorBranches(actor: UserRow, branchIds: number[]): void {
  if (actor.role !== "agente") return;
  if (!branchIds.length || branchIds.some((branchId) => !canAccessBranch(actor, branchId))) {
    redirect("/admin/setores?erro=permissao");
  }
}

function branchesDetail(branches: Array<{ name: string }>): string {
  return branches.length ? `Filiais: ${branches.map((branch) => branch.name).join(" · ")}` : "Sem filial";
}

export async function createSectorAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) redirect("/admin/setores?erro=dados");

  const exists = db
    .prepare("SELECT id FROM sectors WHERE lower(name) = lower(?)")
    .get(name) as { id: number } | undefined;
  if (exists) redirect("/admin/setores?erro=duplicado");

  // Filial é opcional para o administrador; o técnico precisa usar filiais dele.
  const branches = sectorBranches(db, formData);
  ensureSectorBranches(actor, branches.map((branch) => branch.id));

  const created = db
    .prepare("INSERT INTO sectors (name, notes, branch_id, created_at) VALUES (?, ?, ?, ?)")
    .run(
      name,
      String(formData.get("notes") ?? "").trim(),
      branches[0]?.id ?? null,
      new Date().toISOString(),
    );
  saveSectorBranches(db, Number(created.lastInsertRowid), branches.map((branch) => branch.id));

  logActivity({
    kind: "setor",
    action: "Cadastro",
    summary: `Setor criado: ${name}`,
    detail: branchesDetail(branches),
    actorId: actor.id,
    actorName: actor.name,
  });

  revalidatePath("/admin/setores");
  revalidatePath("/usuarios");
  redirect("/admin/setores");
}

export async function updateSectorAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const db = getDb();
  const id = Number(formData.get("sector_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  if (!id || name.length < 2) redirect("/admin/setores?erro=dados");

  const exists = db
    .prepare("SELECT id FROM sectors WHERE lower(name) = lower(?) AND id != ?")
    .get(name, id) as { id: number } | undefined;
  if (exists) redirect("/admin/setores?erro=duplicado");

  const current = db.prepare("SELECT branch_id FROM sectors WHERE id = ?").get(id) as
    | { branch_id: number | null }
    | undefined;
  if (!current) redirect("/admin/setores?erro=dados");
  // Técnico só edita setores que já estão em alguma filial dele e não move para outra.
  if (
    actor.role === "agente" &&
    !sectorBranchIds(db, id).some((branchId) => canAccessBranch(actor, branchId))
  ) {
    redirect("/admin/setores?erro=permissao");
  }

  const branches = sectorBranches(db, formData);
  ensureSectorBranches(actor, branches.map((branch) => branch.id));

  db.prepare("UPDATE sectors SET name = ?, notes = ?, branch_id = ? WHERE id = ?").run(
    name,
    String(formData.get("notes") ?? "").trim(),
    branches[0]?.id ?? null,
    id,
  );
  saveSectorBranches(db, id, branches.map((branch) => branch.id));

  logActivity({
    kind: "setor",
    action: "Edição",
    summary: `Setor atualizado: ${name}`,
    detail: branchesDetail(branches),
    actorId: actor.id,
    actorName: actor.name,
  });

  revalidatePath("/admin/setores");
  revalidatePath("/usuarios");
  redirect("/admin/setores");
}

export async function deleteSectorAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const db = getDb();
  const id = Number(formData.get("sector_id") ?? 0);
  if (!id) redirect("/admin/setores");

  const inUse = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM users WHERE sector_id = ?)
            + (SELECT COUNT(*) FROM tickets WHERE sector_id = ?) AS total`,
    )
    .get(id, id) as { total: number };
  if (inUse.total > 0) redirect("/admin/setores?erro=em_uso");

  const sector = db.prepare("SELECT name FROM sectors WHERE id = ?").get(id) as
    | { name: string }
    | undefined;
  if (!sector) redirect("/admin/setores?erro=dados");
  if (
    actor.role === "agente" &&
    !sectorBranchIds(db, id).some((branchId) => canAccessBranch(actor, branchId))
  ) {
    redirect("/admin/setores?erro=permissao");
  }
  db.prepare("DELETE FROM sectors WHERE id = ?").run(id);

  logActivity({
    kind: "setor",
    action: "Exclusão",
    summary: `Setor excluído: ${sector.name}`,
    actorId: actor.id,
    actorName: actor.name,
  });

  revalidatePath("/admin/setores");
  revalidatePath("/usuarios");
  redirect("/admin/setores");
}
