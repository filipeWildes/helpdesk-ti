"use server";

/**
 * Ações das filas de atendimento.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "../auth";
import { getDb } from "../db";
import { logActivity } from "../activity";

export async function createTeamAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const response = Number(formData.get("response_minutes") ?? 60) || 60;
  const resolution = Number(formData.get("resolution_minutes") ?? 480) || 480;
  if (name.length < 2) redirect("/filas?erro=nome");

  const db = getDb();
  const exists = db.prepare("SELECT id FROM teams WHERE lower(name) = lower(?)").get(name);
  if (exists) redirect("/filas?erro=duplicada");

  const created = db
    .prepare(
      "INSERT INTO teams (name, description, response_minutes, resolution_minutes, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(name, description, response, resolution, new Date().toISOString());

  logActivity({
    kind: "fila",
    action: "Cadastro",
    summary: `Fila criada: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
    teamId: Number(created.lastInsertRowid),
    teamName: name,
  });

  revalidatePath("/filas");
  revalidatePath("/chamados/novo");
  redirect("/filas");
}

export async function updateTeamAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("team_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const response = Number(formData.get("response_minutes") ?? 60) || 60;
  const resolution = Number(formData.get("resolution_minutes") ?? 480) || 480;
  if (!id || name.length < 2) redirect("/filas?erro=nome");

  getDb()
    .prepare(
      "UPDATE teams SET name = ?, description = ?, response_minutes = ?, resolution_minutes = ? WHERE id = ?",
    )
    .run(name, description, response, resolution, id);

  logActivity({
    kind: "fila",
    action: "Edição",
    summary: `Fila atualizada: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
    teamId: id,
    teamName: name,
  });

  revalidatePath("/filas");
  revalidatePath("/chamados");
  revalidatePath("/chamados/novo");
  redirect("/filas");
}

/**
 * Exclui a fila junto com os prazos de SLA dela. Filas com chamados, usuários ou
 * categorias vinculados ficam bloqueadas para não perder histórico.
 */
export async function deleteTeamAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("team_id") ?? 0);
  if (!id) redirect("/filas");

  const inUse = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tickets WHERE team_id = ?)
            + (SELECT COUNT(*) FROM users WHERE team_id = ?)
            + (SELECT COUNT(*) FROM categories WHERE team_id = ?) AS total`,
    )
    .get(id, id, id) as { total: number };
  if (inUse.total > 0) redirect("/filas?erro=em_uso");

  const team = db.prepare("SELECT name FROM teams WHERE id = ?").get(id) as
    | { name: string }
    | undefined;
  db.prepare("DELETE FROM teams WHERE id = ?").run(id);

  logActivity({
    kind: "fila",
    action: "Exclusão",
    summary: `Fila excluída: ${team?.name ?? `#${id}`}`,
    actorId: admin.id,
    actorName: admin.name,
    teamId: id,
    teamName: team?.name ?? "",
  });

  revalidatePath("/filas");
  revalidatePath("/chamados");
  revalidatePath("/chamados/novo");
  revalidatePath("/usuarios");
  redirect("/filas");
}
