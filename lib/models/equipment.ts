/**
 * Consultas de equipamentos e seus relatórios.
 *
 * Camada Model — ver ARQUITETURA.md.
 */

import { getDb } from "../db";
import { inBranchScope } from "../branch-scope";
import {
  equipmentCategoryMeta,
  equipmentStatusLabel,
  equipmentTypeLabel,
  type EquipmentCategory,
  type EquipmentRow,
} from "../types";
import type { Breakdown } from "./shared";

/** Recorte por filial do técnico; ausente = toda a empresa (administrador). */
export interface BranchOptions {
  branchIds?: number[];
}

export function listEquipment(options: BranchOptions = {}): EquipmentRow[] {
  const rows = getDb()
    .prepare(
      `SELECT e.*, u.name AS user_name, s.name AS sector_name, b.name AS branch_name
         FROM equipment e
         LEFT JOIN users u ON u.id = e.user_id
         LEFT JOIN sectors s ON s.id = e.sector_id
         LEFT JOIN branches b ON b.id = e.branch_id
        ORDER BY e.name`,
    )
    .all() as unknown as EquipmentRow[];
  return inBranchScope(rows, options.branchIds ?? null);
}

export function listEquipmentByCategory(
  category: EquipmentCategory,
  options: BranchOptions = {},
): EquipmentRow[] {
  const rows = getDb()
    .prepare(
      `SELECT e.*, u.name AS user_name, s.name AS sector_name, b.name AS branch_name
         FROM equipment e
         LEFT JOIN users u ON u.id = e.user_id
         LEFT JOIN sectors s ON s.id = e.sector_id
         LEFT JOIN branches b ON b.id = e.branch_id
        WHERE e.category = ?
        ORDER BY e.name`,
    )
    .all(category) as unknown as EquipmentRow[];
  return inBranchScope(rows, options.branchIds ?? null);
}

export interface EquipmentSummary {
  total: number;
  emUso: number;
  livres: number;
  manutencao: number;
  defeito: number;
  descartados: number;
  notebooks: number;
  desktops: number;
}

/** Totais do inventário, opcionalmente restritos a uma categoria. */

export function getEquipmentSummary(
  category?: EquipmentCategory,
  options: BranchOptions = {},
): EquipmentSummary {
  const rows = category ? listEquipmentByCategory(category, options) : listEquipment(options);
  return {
    total: rows.length,
    emUso: rows.filter((row) => row.status === "em_uso").length,
    livres: rows.filter((row) => row.status === "livre").length,
    manutencao: rows.filter((row) => row.status === "manutencao").length,
    defeito: rows.filter((row) => row.status === "defeito").length,
    descartados: rows.filter((row) => row.status === "descartado").length,
    notebooks: rows.filter((row) => row.type === "notebook").length,
    desktops: rows.filter((row) => row.type === "desktop").length,
  };
}

export interface EquipmentReport {
  total: number;
  inUse: number;
  maintenance: number;
  defective: number;
  discarded: number;
  withoutOwner: number;
  byCategory: Breakdown[];
  byStatus: Breakdown[];
  bySector: Breakdown[];
  byType: Breakdown[];
  items: EquipmentRow[];
}

/** Indicadores do inventário completo de equipamentos (todas as categorias). */

export function getEquipmentReport(options: BranchOptions = {}): EquipmentReport {
  const items = listEquipment(options);
  const countBy = (pick: (item: EquipmentRow) => string) => {
    const totals = new Map<string, number>();
    for (const item of items) totals.set(pick(item), (totals.get(pick(item)) ?? 0) + 1);
    return [...totals.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));
  };
  const categoryLabel = (item: EquipmentRow) =>
    item.category === "impressora"
      ? "Impressoras"
      : (equipmentCategoryMeta(item.category)?.plural ?? "Outros");

  return {
    total: items.length,
    inUse: items.filter((item) => item.status === "em_uso").length,
    maintenance: items.filter((item) => item.status === "manutencao").length,
    defective: items.filter((item) => item.status === "defeito").length,
    discarded: items.filter((item) => item.status === "descartado").length,
    withoutOwner: items.filter((item) => !item.user_id).length,
    byCategory: countBy(categoryLabel),
    byStatus: countBy((item) => equipmentStatusLabel(item.status)),
    bySector: countBy((item) => item.sector_name ?? "Sem setor"),
    byType: countBy((item) => equipmentTypeLabel(item.type)),
    items,
  };
}

/**
 * Equipamentos que o solicitante pode vincular ao chamado: os dele e os que ainda
 * não têm responsável definido no inventário.
 */

export function listEquipmentByUser(userId: number): EquipmentRow[] {
  return getDb()
    .prepare(
      `SELECT e.*, u.name AS user_name, b.name AS branch_name
         FROM equipment e
         LEFT JOIN users u ON u.id = e.user_id
         LEFT JOIN branches b ON b.id = e.branch_id
        WHERE e.user_id = ? OR e.user_id IS NULL
        ORDER BY e.name`,
    )
    .all(userId) as unknown as EquipmentRow[];
}
