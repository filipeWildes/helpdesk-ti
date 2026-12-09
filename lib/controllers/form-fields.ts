"use server";

/**
 * Ações do formulário personalizável (campos, ordem e visibilidade).
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import type { DatabaseSync } from "node:sqlite";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "../activity";
import { requireAdmin } from "../auth";
import { getDb } from "../db";
import { listFormFields } from "../queries";
import { EQUIPMENT_PATH, PRINTING_PATH, PRINTERS_PATH } from "../routes";
import { slugify } from "../services/identity";
import { FORM_FIELD_TYPES, type FormFieldRow } from "../types";

const FORM_SCOPE_PATHS = {
  chamado: "/admin/formulario/campos",
  equipamento: "/admin/equipamentos/campos",
  impressora: "/admin/equipamentos/impressoras/campos",
  insumo: "/admin/impressao/campos",
} as const;

const FORM_SCOPE_LABELS = {
  chamado: "chamados",
  equipamento: "equipamentos",
  impressora: "impressoras",
  insumo: "insumos",
} as const;

function formScopeFrom(value: FormDataEntryValue | null): keyof typeof FORM_SCOPE_PATHS {
  return value === "equipamento" || value === "insumo" ? value : "chamado";
}

function parseFieldType(value: FormDataEntryValue | null) {
  const type = FORM_FIELD_TYPES.find((item) => item.value === value);
  return type ? type.value : null;
}

function fieldWidth(value: FormDataEntryValue | null): "full" | "half" {
  return value === "half" ? "half" : "full";
}

/** Uma opção por linha; aceita também ponto e vírgula como separador. */

function parseFieldOptions(value: FormDataEntryValue | null): string {
  return String(value ?? "")
    .split(/[\n;]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .join("\n");
}

/** Substitui as opções de uma lista em `form_field_options`, preservando a ordem. */

function saveFieldOptions(db: DatabaseSync, fieldId: number, options: string) {
  db.prepare("DELETE FROM form_field_options WHERE field_id = ?").run(fieldId);
  const insert = db.prepare(
    "INSERT INTO form_field_options (field_id, position, value) VALUES (?, ?, ?)",
  );
  options
    .split("\n")
    .map((value) => value.trim())
    .filter(Boolean)
    .forEach((value, index) => insert.run(fieldId, index + 1, value));
}

export async function createFormFieldAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const scope = formScopeFrom(formData.get("scope"));
  const path = FORM_SCOPE_PATHS[scope];
  const label = String(formData.get("label") ?? "").trim();
  const type = parseFieldType(formData.get("field_type"));
  if (label.length < 2 || !type) redirect(`${path}?erro=dados`);

  const options = type === "select" ? parseFieldOptions(formData.get("options")) : "";
  if (type === "select" && !options) redirect(`${path}?erro=opcoes`);

  const taken = new Set(
    (
      db.prepare("SELECT field_key FROM form_fields WHERE scope = ?").all(scope) as Array<{
        field_key: string;
      }>
    ).map((row) => row.field_key),
  );
  const base = `cf_${slugify(label) || "campo"}`;
  let key = base;
  let suffix = 1;
  while (taken.has(key)) key = `${base}_${++suffix}`;

  const last = db
    .prepare("SELECT COALESCE(MAX(position), -1) AS position FROM form_fields WHERE scope = ?")
    .get(scope) as { position: number };

  const created = db
    .prepare(
      `INSERT INTO form_fields (scope, field_key, label, field_type, placeholder, required, width, position, visible, system, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`,
    )
    .run(
      scope,
      key,
      label,
      type,
      String(formData.get("placeholder") ?? "").trim(),
      formData.get("required") ? 1 : 0,
      fieldWidth(formData.get("width")),
      last.position + 1,
      new Date().toISOString(),
    );
  saveFieldOptions(db, Number(created.lastInsertRowid), options);

  logActivity({
    kind: "sistema",
    action: "Campo do formulário criado",
    summary: `Campo “${label}” criado no formulário de ${FORM_SCOPE_LABELS[scope]}`,
    detail: `Tipo ${type} · ${
      formData.get("required") ? "obrigatório" : "opcional"
    } · largura ${fieldWidth(formData.get("width")) === "half" ? "meia" : "total"}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(path);
  if (scope === "chamado") revalidatePath("/chamados/novo");
  if (scope === "equipamento") revalidatePath(EQUIPMENT_PATH);
  if (scope === "insumo") revalidatePath(PRINTING_PATH);
  redirect(`${path}?ok=criado`);
}

export async function updateFormFieldAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("field_id") ?? 0);
  const field = db.prepare("SELECT * FROM form_fields WHERE id = ?").get(id) as
    | FormFieldRow
    | undefined;
  if (!field) redirect(FORM_SCOPE_PATHS.chamado);
  const path = FORM_SCOPE_PATHS[field.scope];

  const label = String(formData.get("label") ?? "").trim();
  if (label.length < 2) redirect(`${path}?erro=dados`);

  // Campos fixos mudam rótulo, dica e largura; tipo e opções são controlados pelo sistema.
  if (field.system) {
    db.prepare("UPDATE form_fields SET label = ?, placeholder = ?, width = ? WHERE id = ?").run(
      label,
      String(formData.get("placeholder") ?? "").trim(),
      fieldWidth(formData.get("width")),
      id,
    );
  } else {
    const type = parseFieldType(formData.get("field_type")) ?? field.field_type;
    const options = type === "select" ? parseFieldOptions(formData.get("options")) : "";
    if (type === "select" && !options) redirect(`${path}?erro=opcoes`);

    db.prepare(
      `UPDATE form_fields
          SET label = ?, field_type = ?, placeholder = ?, required = ?, width = ?
        WHERE id = ?`,
    ).run(
      label,
      type,
      String(formData.get("placeholder") ?? "").trim(),
      formData.get("required") ? 1 : 0,
      fieldWidth(formData.get("width")),
      id,
    );
    saveFieldOptions(db, id, options);
  }

  logActivity({
    kind: "sistema",
    action: "Campo do formulário alterado",
    summary: `Campo “${field.label}” alterado no formulário de ${FORM_SCOPE_LABELS[field.scope]}`,
    detail: `Rótulo anterior: “${field.label}” · rótulo atual: “${label}”`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(path);
  if (field.scope === "chamado") revalidatePath("/chamados/novo");
  if (field.scope === "equipamento") {
    revalidatePath(EQUIPMENT_PATH);
    revalidatePath("/admin/equipamentos/computadores");
    revalidatePath("/admin/equipamentos/smartphones");
    revalidatePath("/admin/equipamentos/outros");
  }
  if (field.scope === "insumo") revalidatePath(PRINTING_PATH);
  redirect(`${path}?ok=salvo`);
}

export async function deleteFormFieldAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("field_id") ?? 0);
  if (!id) redirect(FORM_SCOPE_PATHS.chamado);

  const field = db
    .prepare("SELECT system, scope, label FROM form_fields WHERE id = ?")
    .get(id) as { system: number; scope: FormFieldRow["scope"]; label: string } | undefined;
  if (!field) redirect(FORM_SCOPE_PATHS.chamado);
  const path = FORM_SCOPE_PATHS[field.scope];
  if (field.system) redirect(`${path}?erro=sistema`);

  // Respostas já gravadas: ocultar preserva o histórico e os relatórios.
  const answers = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM ticket_field_values WHERE field_id = ?)
            + (SELECT COUNT(*) FROM equipment_field_values WHERE field_id = ?)
            + (SELECT COUNT(*) FROM supply_field_values WHERE field_id = ?)
            + (SELECT COUNT(*) FROM printer_field_values WHERE field_id = ?) AS total`,
    )
    .get(id, id, id, id) as { total: number };
  if (answers.total > 0) redirect(`${path}?erro=em_uso`);

  db.prepare("DELETE FROM form_fields WHERE id = ?").run(id);

  logActivity({
    kind: "sistema",
    action: "Campo do formulário excluído",
    summary: `Campo “${field.label}” excluído do formulário de ${FORM_SCOPE_LABELS[field.scope]}`,
    detail: "O campo não tinha respostas gravadas e saiu do banco.",
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(path);
  if (field.scope === "chamado") revalidatePath("/chamados/novo");
  if (field.scope === "equipamento") {
    revalidatePath(EQUIPMENT_PATH);
    revalidatePath("/admin/equipamentos/computadores");
    revalidatePath("/admin/equipamentos/smartphones");
    revalidatePath("/admin/equipamentos/outros");
  }
  if (field.scope === "impressora") revalidatePath(PRINTERS_PATH);
  if (field.scope === "insumo") revalidatePath(PRINTING_PATH);
  redirect(`${path}?ok=excluido`);
}

export async function moveFormFieldAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("field_id") ?? 0);
  const direction = formData.get("dir") === "up" ? -1 : 1;
  const current = db.prepare("SELECT scope FROM form_fields WHERE id = ?").get(id) as
    | { scope: FormFieldRow["scope"] }
    | undefined;
  if (!current) return;
  const fields = listFormFields(true, current.scope);
  const index = fields.findIndex((field) => field.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= fields.length) return;

  const update = db.prepare("UPDATE form_fields SET position = ? WHERE id = ?");
  update.run(fields[target].position, fields[index].id);
  update.run(fields[index].position, fields[target].id);

  logActivity({
    kind: "sistema",
    action: "Campo do formulário reordenado",
    summary: `Campo “${fields[index].label}” movido para ${
      direction < 0 ? "cima" : "baixo"
    } no formulário de ${FORM_SCOPE_LABELS[current.scope]}`,
    detail: `Passou a ficar antes de “${fields[target].label}”.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  // Sem redirect: o cliente atualiza os dados e mantém a posição de rolagem.
  const path = FORM_SCOPE_PATHS[current.scope];
  revalidatePath(path);
  if (current.scope === "chamado") revalidatePath("/chamados/novo");
  if (current.scope === "equipamento") revalidatePath(EQUIPMENT_PATH);
  if (current.scope === "impressora") revalidatePath(PRINTERS_PATH);
  if (current.scope === "insumo") revalidatePath(PRINTING_PATH);
}

export async function toggleFormFieldAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("field_id") ?? 0);
  if (!id) redirect(FORM_SCOPE_PATHS.chamado);

  const field = db.prepare("SELECT * FROM form_fields WHERE id = ?").get(id) as
    | FormFieldRow
    | undefined;
  if (!field) redirect(FORM_SCOPE_PATHS.chamado);
  const path = FORM_SCOPE_PATHS[field.scope];

  const locked =
    field.system === 1 &&
    ["subject", "description", "name"].includes(field.field_key);
  if (locked && field.visible === 1) redirect(`${path}?erro=obrigatorio`);

  const nextVisible = field.visible ? 0 : 1;
  db.prepare("UPDATE form_fields SET visible = ? WHERE id = ?").run(nextVisible, id);

  logActivity({
    kind: "sistema",
    action: "Visibilidade de campo alterada",
    summary: `Campo “${field.label}” ${nextVisible ? "exibido" : "ocultado"} no formulário de ${FORM_SCOPE_LABELS[field.scope]}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(path);
  if (field.scope === "chamado") revalidatePath("/chamados/novo");
  if (field.scope === "equipamento") {
    revalidatePath(EQUIPMENT_PATH);
    revalidatePath("/admin/equipamentos/computadores");
    revalidatePath("/admin/equipamentos/smartphones");
    revalidatePath("/admin/equipamentos/outros");
  }
  if (field.scope === "impressora") revalidatePath(PRINTERS_PATH);
  if (field.scope === "insumo") revalidatePath(PRINTING_PATH);
  redirect(path);
}
