import type { DatabaseSync } from "node:sqlite";
import { redirect } from "next/navigation";
import { listFormFields } from "../queries";

/**
 * Apoio compartilhado entre controllers.
 *
 * Fica fora dos módulos com `"use server"` porque um arquivo de server actions
 * só pode exportar funções assíncronas — aqui as funções são síncronas e
 * reaproveitadas por mais de um domínio (equipamentos e insumos de impressão).
 */

/** Exige o preenchimento dos campos personalizados marcados como obrigatórios. */
export function validateCustomFields(
  scope: "equipamento" | "impressora" | "insumo",
  formData: FormData,
  path: string,
) {
  for (const field of listFormFields(false, scope).filter((item) => item.system === 0)) {
    if (field.required && !String(formData.get(field.field_key) ?? "").trim()) {
      redirect(`${path}?erro=campos`);
    }
  }
}

/** Substitui as respostas dos campos personalizados de um registro. */
export function saveCustomFieldValues(
  db: DatabaseSync,
  scope: "equipamento" | "impressora" | "insumo",
  table: "equipment_field_values" | "printer_field_values" | "supply_field_values",
  idColumn: "equipment_id" | "printer_id" | "supply_id",
  recordId: number,
  formData: FormData,
) {
  db.prepare(`DELETE FROM ${table} WHERE ${idColumn} = ?`).run(recordId);
  const insert = db.prepare(`INSERT INTO ${table} (${idColumn}, field_id, value) VALUES (?, ?, ?)`);
  for (const field of listFormFields(true, scope).filter((item) => item.system === 0)) {
    const value = String(formData.get(field.field_key) ?? "").trim();
    if (value) insert.run(recordId, field.id, value);
  }
}
