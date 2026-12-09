/**
 * Consultas de campos personalizados e respostas por registro.
 *
 * Camada Model — ver ARQUITETURA.md.
 */

import { getDb } from "../db";
import { type FormFieldRow, type FormScope, type TicketFieldValue } from "../types";

export function listFormFields(
  includeHidden = true,
  scope: FormScope = "chamado",
): FormFieldRow[] {
  const db = getDb();
  const fields = db
    .prepare(
      `SELECT * FROM form_fields WHERE scope = ? ${includeHidden ? "" : "AND visible = 1"}
        ORDER BY position, id`,
    )
    .all(scope) as unknown as Array<Omit<FormFieldRow, "options">>;
  const options = db
    .prepare("SELECT field_id, value FROM form_field_options ORDER BY field_id, position")
    .all() as Array<{ field_id: number; value: string }>;

  const byField = new Map<number, string[]>();
  for (const option of options) {
    const list = byField.get(option.field_id) ?? [];
    list.push(option.value);
    byField.set(option.field_id, list);
  }

  return fields.map((field) => ({
    ...field,
    options: (byField.get(field.id) ?? []).join("\n"),
  }));
}

/** Respostas dos campos personalizados de um chamado, na ordem do formulário. */

export function listTicketFieldValues(ticketId: number): TicketFieldValue[] {
  return getDb()
    .prepare(
      `SELECT f.label AS label, v.value AS value
         FROM ticket_field_values v
         JOIN form_fields f ON f.id = v.field_id
        WHERE v.ticket_id = ? AND f.system = 0 AND trim(v.value) != ''
        ORDER BY f.position, f.id`,
    )
    .all(ticketId) as unknown as TicketFieldValue[];
}

/** Respostas dos campos personalizados de um equipamento, por id de campo. */

export function equipmentFieldValues(equipmentId: number): Record<number, string> {
  const rows = getDb()
    .prepare("SELECT field_id, value FROM equipment_field_values WHERE equipment_id = ?")
    .all(equipmentId) as Array<{ field_id: number; value: string }>;
  return Object.fromEntries(rows.map((row) => [row.field_id, row.value]));
}

/** Respostas dos campos personalizados de um insumo, por id de campo. */

export function supplyFieldValues(supplyId: number): Record<number, string> {
  const rows = getDb()
    .prepare("SELECT field_id, value FROM supply_field_values WHERE supply_id = ?")
    .all(supplyId) as Array<{ field_id: number; value: string }>;
  return Object.fromEntries(rows.map((row) => [row.field_id, row.value]));
}
