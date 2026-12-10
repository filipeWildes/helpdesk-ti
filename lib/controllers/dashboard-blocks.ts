"use server";

/**
 * Ações dos quadros personalizados do Painel 2.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "../auth";
import { getDb } from "../db";
import {
  blockKindFor,
  dashboardMetric,
  dashboardMetricsForRole,
  dashboardSpan,
  metricAcceptsKind,
  type DashboardBlockKind,
} from "../dashboard-blocks";
import type { Role } from "../types";

const PATH = "/dashboard";
type Db = ReturnType<typeof getDb>;

function orderedIds(db: Db, userId: number): number[] {
  return (
    db
      .prepare("SELECT id FROM dashboard_blocks WHERE user_id = ? ORDER BY position, id")
      .all(userId) as Array<{ id: number }>
  ).map((row) => row.id);
}

function saveOrder(db: Db, userId: number, ids: number[]): void {
  const now = new Date().toISOString();
  const update = db.prepare(
    "UPDATE dashboard_blocks SET position = ?, updated_at = ? WHERE id = ? AND user_id = ?",
  );
  ids.forEach((id, index) => update.run(index + 1, now, id, userId));
}

function insertAt(ids: number[], id: number, requested: number): void {
  const index = Math.max(0, Math.min(ids.length, (Number.isFinite(requested) ? requested : ids.length + 1) - 1));
  ids.splice(index, 0, id);
}

function parseTarget(value: FormDataEntryValue | null): number {
  const number = Math.round(Number(value ?? 0));
  return Number.isFinite(number) && number > 0 ? Math.min(100000000, number) : 0;
}

/**
 * Valida o tipo e a informação do formulário: a informação precisa existir, ser
 * compatível com o tipo de quadro e estar liberada para o papel do usuário.
 */
function parseBlockForm(
  formData: FormData,
  role: Role,
): { kind: DashboardBlockKind; metricKey: string; metricLabel: string } | null {
  const kind = blockKindFor(String(formData.get("kind") ?? ""))?.value;
  // O gráfico de barras pode comparar mais de uma informação; os demais tipos
  // continuam com uma única informação.
  const rawKeys =
    kind === "barras"
      ? formData.getAll("metric").map((value) => String(value).trim())
      : [String(formData.get("metric") ?? "").trim()];
  const keys = [...new Set(rawKeys.filter(Boolean))];
  if (!kind || !keys.length) return null;

  const allowed = dashboardMetricsForRole(role);
  const metrics = keys.map((key) => dashboardMetric(key));
  if (metrics.some((metric) => !metric)) return null;
  const valid = metrics as NonNullable<(typeof metrics)[number]>[];
  if (valid.some((metric) => !metricAcceptsKind(metric, kind))) return null;
  if (valid.some((metric) => !allowed.some((item) => item.key === metric.key))) return null;

  return {
    kind,
    metricKey: valid.map((metric) => metric.key).join(","),
    metricLabel: valid.map((metric) => metric.label).join(" · "),
  };
}


export async function createDashboardBlockAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const db = getDb();
  const parsed = parseBlockForm(formData, user.role);
  if (!parsed) redirect(`${PATH}?erro=dados`);

  const title = String(formData.get("title") ?? "").trim().slice(0, 80) || parsed.metricLabel;
  const span = dashboardSpan(formData.get("span"));
  const target = parseTarget(formData.get("target"));
  const now = new Date().toISOString();

  const result = db
    .prepare(
      `INSERT INTO dashboard_blocks (user_id, title, kind, metric, position, span, target, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    )
    .run(user.id, title, parsed.kind, parsed.metricKey, span, target, now, now);
  const id = Number(result.lastInsertRowid);

  const ids = orderedIds(db, user.id).filter((item) => item !== id);
  insertAt(ids, id, Number(formData.get("position") ?? ids.length + 1));
  saveOrder(db, user.id, ids);

  revalidatePath(PATH);
  redirect(PATH);
}

export async function updateDashboardBlockAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const db = getDb();
  const id = Number(formData.get("id") ?? 0) || 0;
  const current = db
    .prepare("SELECT id FROM dashboard_blocks WHERE id = ? AND user_id = ?")
    .get(id, user.id);
  if (!current) redirect(PATH);

  const parsed = parseBlockForm(formData, user.role);
  if (!parsed) redirect(`${PATH}?erro=dados`);

  const title = String(formData.get("title") ?? "").trim().slice(0, 80) || parsed.metricLabel;
  const span = dashboardSpan(formData.get("span"));
  const target = parseTarget(formData.get("target"));

  db.prepare(
    `UPDATE dashboard_blocks
        SET title = ?, kind = ?, metric = ?, span = ?, target = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`,
  ).run(title, parsed.kind, parsed.metricKey, span, target, new Date().toISOString(), id, user.id);

  const ids = orderedIds(db, user.id).filter((item) => item !== id);
  insertAt(ids, id, Number(formData.get("position") ?? ids.length + 1));
  saveOrder(db, user.id, ids);

  revalidatePath(PATH);
  redirect(PATH);
}

export async function deleteDashboardBlockAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const db = getDb();
  const id = Number(formData.get("id") ?? 0) || 0;

  db.prepare("DELETE FROM dashboard_blocks WHERE id = ? AND user_id = ?").run(id, user.id);
  saveOrder(db, user.id, orderedIds(db, user.id));

  revalidatePath(PATH);
  redirect(PATH);
}

export async function moveDashboardBlockAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const db = getDb();
  const id = Number(formData.get("id") ?? 0) || 0;
  const direction = formData.get("direction") === "up" ? -1 : 1;

  const ids = orderedIds(db, user.id);
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from >= 0 && to >= 0 && to < ids.length) {
    [ids[from], ids[to]] = [ids[to], ids[from]];
    saveOrder(db, user.id, ids);
  }

  revalidatePath(PATH);
  redirect(PATH);
}
