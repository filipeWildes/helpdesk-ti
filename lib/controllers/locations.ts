"use server";

/**
 * Ações de cidades e filiais.
 *
 * Uma cidade agrupa filiais; cada filial pode ter um técnico responsável e é
 * usada no cadastro de usuários e na atribuição automática dos chamados.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "../auth";
import { getDb } from "../db";
import { logActivity } from "../activity";

const PATH = "/admin/cidades";

/** Técnico responsável: precisa ser um integrante ativo da equipe de TI. */
function resolveTechnician(id: number): { id: number; name: string } | undefined {
  if (!id) return undefined;
  const row = getDb()
    .prepare("SELECT id, name, role, active FROM users WHERE id = ?")
    .get(id) as { id: number; name: string; role: string; active: number } | undefined;
  if (!row || row.active !== 1 || row.role === "solicitante") return undefined;
  return { id: row.id, name: row.name };
}

/** Lista dos técnicos escolhidos no formulário (o primeiro é o responsável principal). */
function resolveTechnicians(values: FormDataEntryValue[]): Array<{ id: number; name: string }> {
  const ids = [...new Set(values.map((value) => Number(value) || 0).filter(Boolean))];
  return ids
    .map((id) => resolveTechnician(id))
    .filter((technician): technician is { id: number; name: string } => Boolean(technician));
}

/** Regrava os responsáveis da filial na ordem escolhida. */
function saveBranchTechnicians(
  branchId: number,
  technicians: Array<{ id: number; name: string }>,
): void {
  const db = getDb();
  db.prepare("DELETE FROM branch_technicians WHERE branch_id = ?").run(branchId);
  const insert = db.prepare(
    "INSERT OR IGNORE INTO branch_technicians (branch_id, user_id, position) VALUES (?, ?, ?)",
  );
  technicians.forEach((technician, index) => insert.run(branchId, technician.id, index + 1));
}

function techniciansDetail(technicians: Array<{ name: string }>): string {
  return technicians.length
    ? `Técnico${technicians.length > 1 ? "s responsáveis" : " responsável"}: ${technicians
        .map((technician) => technician.name)
        .join(" · ")}`
    : "Sem técnico responsável";
}

export async function createCityAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  const state = String(formData.get("state") ?? "")
    .trim()
    .toUpperCase()
    .slice(0, 2);
  if (name.length < 2) redirect(`${PATH}?erro=dados`);

  const exists = db
    .prepare("SELECT id FROM cities WHERE lower(name) = lower(?)")
    .get(name) as { id: number } | undefined;
  if (exists) redirect(`${PATH}?erro=duplicado`);

  db.prepare("INSERT INTO cities (name, state, notes, created_at) VALUES (?, ?, ?, ?)").run(
    name,
    state,
    String(formData.get("notes") ?? "").trim(),
    new Date().toISOString(),
  );

  logActivity({
    kind: "setor",
    action: "Cadastro",
    summary: `Cidade criada: ${name}${state ? `/${state}` : ""}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(PATH);
  revalidatePath("/usuarios");
  redirect(PATH);
}

export async function updateCityAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("city_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  const state = String(formData.get("state") ?? "")
    .trim()
    .toUpperCase()
    .slice(0, 2);
  if (!id || name.length < 2) redirect(`${PATH}?erro=dados`);

  const exists = db
    .prepare("SELECT id FROM cities WHERE lower(name) = lower(?) AND id != ?")
    .get(name, id) as { id: number } | undefined;
  if (exists) redirect(`${PATH}?erro=duplicado`);

  db.prepare("UPDATE cities SET name = ?, state = ?, notes = ? WHERE id = ?").run(
    name,
    state,
    String(formData.get("notes") ?? "").trim(),
    id,
  );

  logActivity({
    kind: "setor",
    action: "Edição",
    summary: `Cidade atualizada: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(PATH);
  revalidatePath("/usuarios");
  redirect(PATH);
}

export async function deleteCityAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("city_id") ?? 0);
  if (!id) redirect(PATH);

  const branches = db
    .prepare("SELECT COUNT(*) AS total FROM branches WHERE city_id = ?")
    .get(id) as { total: number };
  if (branches.total > 0) redirect(`${PATH}?erro=cidade_com_filiais`);

  const city = db.prepare("SELECT name FROM cities WHERE id = ?").get(id) as
    | { name: string }
    | undefined;
  db.prepare("DELETE FROM cities WHERE id = ?").run(id);

  logActivity({
    kind: "setor",
    action: "Exclusão",
    summary: `Cidade excluída: ${city?.name ?? `#${id}`}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(PATH);
  redirect(PATH);
}

export async function createBranchAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const cityId = Number(formData.get("city_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) redirect(`${PATH}?erro=dados`);

  const city = db.prepare("SELECT id, name FROM cities WHERE id = ?").get(cityId) as
    | { id: number; name: string }
    | undefined;
  if (!city) redirect(`${PATH}?erro=cidade`);

  const exists = db
    .prepare("SELECT id FROM branches WHERE city_id = ? AND lower(name) = lower(?)")
    .get(cityId, name) as { id: number } | undefined;
  if (exists) redirect(`${PATH}?erro=filial_duplicada`);

  const technicians = resolveTechnicians(formData.getAll("technician_id"));

  const created = db
    .prepare(
      "INSERT INTO branches (city_id, name, technician_id, notes, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(
      cityId,
      name,
      technicians[0]?.id ?? null,
      String(formData.get("notes") ?? "").trim(),
      new Date().toISOString(),
    );
  saveBranchTechnicians(Number(created.lastInsertRowid), technicians);

  logActivity({
    kind: "setor",
    action: "Cadastro",
    summary: `Filial criada: ${city.name} · ${name}`,
    detail: techniciansDetail(technicians),
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(PATH);
  revalidatePath("/usuarios");
  redirect(PATH);
}

export async function updateBranchAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("branch_id") ?? 0);
  const cityId = Number(formData.get("city_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  if (!id || name.length < 2) redirect(`${PATH}?erro=dados`);

  const city = db.prepare("SELECT id FROM cities WHERE id = ?").get(cityId) as
    | { id: number }
    | undefined;
  if (!city) redirect(`${PATH}?erro=cidade`);

  const exists = db
    .prepare("SELECT id FROM branches WHERE city_id = ? AND lower(name) = lower(?) AND id != ?")
    .get(cityId, name, id) as { id: number } | undefined;
  if (exists) redirect(`${PATH}?erro=filial_duplicada`);

  const technicians = resolveTechnicians(formData.getAll("technician_id"));

  db.prepare(
    "UPDATE branches SET city_id = ?, name = ?, technician_id = ?, notes = ? WHERE id = ?",
  ).run(cityId, name, technicians[0]?.id ?? null, String(formData.get("notes") ?? "").trim(), id);
  saveBranchTechnicians(id, technicians);

  logActivity({
    kind: "setor",
    action: "Edição",
    summary: `Filial atualizada: ${name}`,
    detail: techniciansDetail(technicians),
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(PATH);
  revalidatePath("/usuarios");
  revalidatePath("/chamados");
  redirect(PATH);
}

export async function deleteBranchAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("branch_id") ?? 0);
  if (!id) redirect(PATH);

  const inUse = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM users WHERE branch_id = ?)
            + (SELECT COUNT(*) FROM tickets WHERE branch_id = ?) AS total`,
    )
    .get(id, id) as { total: number };
  if (inUse.total > 0) redirect(`${PATH}?erro=filial_em_uso`);

  const branch = db.prepare("SELECT name FROM branches WHERE id = ?").get(id) as
    | { name: string }
    | undefined;
  db.prepare("DELETE FROM branches WHERE id = ?").run(id);

  logActivity({
    kind: "setor",
    action: "Exclusão",
    summary: `Filial excluída: ${branch?.name ?? `#${id}`}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(PATH);
  revalidatePath("/usuarios");
  redirect(PATH);
}
