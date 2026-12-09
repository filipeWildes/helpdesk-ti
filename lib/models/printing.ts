/**
 * Consultas de impressoras, insumos e movimentações.
 *
 * Camada Model — ver ARQUITETURA.md.
 */

import { getDb } from "../db";
import { inBranchScope } from "../branch-scope";
import {
  supplyCategoryLabel,
  type PrintSupplyRow,
  type PrinterRow,
  type SupplyArea,
  type SupplyMovementRow,
} from "../types";
import { listFormFields } from "./form-fields";
import type { Breakdown } from "./shared";

/** Recorte por filial do técnico; ausente = toda a empresa (administrador). */
import type { BranchOptions } from "./equipment";

export type { BranchOptions };

/** Recorte por filial e por área do estoque (impressão ou informática). */
export type SupplyQueryOptions = BranchOptions & { area?: SupplyArea };

export function listPrinters(options: BranchOptions = {}): PrinterRow[] {
  const rows = getDb()
    .prepare(
      `SELECT e.id, e.name, e.printer_kind AS kind, e.asset_tag, e.brand, e.model, e.location,
              e.notes, e.photo_path, e.created_at, e.branch_id, b.name AS branch_name, e.status,
              CASE WHEN e.status = 'descartado' THEN 0 ELSE 1 END AS active,
              (SELECT COUNT(*) FROM print_supply_movements m WHERE m.printer_id = e.id) AS movements_count,
              (SELECT MAX(m.created_at) FROM print_supply_movements m WHERE m.printer_id = e.id) AS last_movement_at
         FROM equipment e
         LEFT JOIN branches b ON b.id = e.branch_id
        WHERE e.category = 'impressora'
        ORDER BY active DESC, e.printer_kind, e.name`,
    )
    .all() as unknown as PrinterRow[];
  return inBranchScope(rows, options.branchIds ?? null);
}

/** Respostas dos campos personalizados de uma impressora. */

export function printerFieldValues(printerId: number): Record<number, string> {
  const rows = getDb()
    .prepare("SELECT field_id, value FROM printer_field_values WHERE printer_id = ?")
    .all(printerId) as Array<{ field_id: number; value: string }>;
  return Object.fromEntries(rows.map((row) => [row.field_id, row.value]));
}

/** Saldo atual = entradas menos saídas do livro de movimentações. */

export function listPrintSupplies(options: SupplyQueryOptions = {}): PrintSupplyRow[] {
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString();
  const conditions: string[] = [];
  const params: string[] = [cutoff];
  if (options.area) {
    conditions.push("s.area = ?");
    params.push(options.area);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = getDb()
    .prepare(
      `SELECT s.*,
              COALESCE((SELECT SUM(CASE m.kind WHEN 'entrada' THEN m.quantity ELSE -m.quantity END)
                          FROM print_supply_movements m WHERE m.supply_id = s.id), 0) AS stock,
              (SELECT COUNT(*) FROM print_supply_movements m WHERE m.supply_id = s.id) AS movements_count,
              COALESCE((SELECT SUM(m.quantity) FROM print_supply_movements m
                         WHERE m.supply_id = s.id AND m.kind = 'saida' AND m.created_at >= ?), 0) AS used_30d,
              s.branch_id, b.name AS branch_name
         FROM print_supplies s
         LEFT JOIN branches b ON b.id = s.branch_id
         ${where}
         ORDER BY s.category, s.name`,
    )
    .all(...params) as unknown as PrintSupplyRow[];
  return inBranchScope(rows, options.branchIds ?? null);
}

/** Movimento ainda válido: nem foi desfeito, nem é o lançamento de desfazimento. */

export function isEffectiveMovement(movement: SupplyMovementRow): boolean {
  return !movement.reversed_at && !movement.reversal_of_id;
}

export function listSupplyMovements(
  options: { days?: number; limit?: number } & SupplyQueryOptions = {},
): SupplyMovementRow[] {
  const days = options.days ?? 0;
  const cutoff = days > 0 ? new Date(Date.now() - days * 864e5).toISOString() : null;
  const conditions: string[] = [];
  const params: Array<string | number> = [];
  if (cutoff) {
    conditions.push("m.created_at >= ?");
    params.push(cutoff);
  }
  if (options.area) {
    conditions.push("s.area = ?");
    params.push(options.area);
  }
  // A filial do movimento é a do insumo movimentado.
  if (options.branchIds) {
    if (!options.branchIds.length) {
      conditions.push("0");
    } else {
      conditions.push(`s.branch_id IN (${options.branchIds.map(() => "?").join(",")})`);
      params.push(...options.branchIds);
    }
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(options.limit ?? 100);

  return getDb()
    .prepare(
      `SELECT m.*, s.name AS supply_name, s.category AS category, s.unit AS unit,
              s.area AS area, p.name AS printer_name, u.name AS actor_name,
              eq.name AS equipment_name,
              sct.name AS sector_name, rq.name AS requester_name
         FROM print_supply_movements m
         JOIN print_supplies s ON s.id = m.supply_id
         LEFT JOIN equipment p ON p.id = m.printer_id
         LEFT JOIN equipment eq ON eq.id = m.equipment_id
         LEFT JOIN users u ON u.id = m.actor_id
         LEFT JOIN sectors sct ON sct.id = m.sector_id
         LEFT JOIN users rq ON rq.id = m.requester_id
         ${where}
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT ?`,
    )
    .all(...params) as unknown as SupplyMovementRow[];
}

export interface PrintingOverview {
  printers: number;
  activePrinters: number;
  supplies: number;
  lowStock: PrintSupplyRow[];
  consumed30: number;
  movements30: number;
}

export function getPrintingOverview(options: SupplyQueryOptions = {}): PrintingOverview {
  const printers = listPrinters(options);
  const supplies = listPrintSupplies(options);
  const movements = listSupplyMovements({ days: 30, limit: 100000, ...options }).filter(
    isEffectiveMovement,
  );
  return {
    printers: printers.length,
    activePrinters: printers.filter((printer) => printer.active === 1).length,
    supplies: supplies.length,
    lowStock: supplies.filter((supply) => supply.stock <= supply.min_stock),
    consumed30: supplies.reduce((sum, supply) => sum + supply.used_30d, 0),
    movements30: movements.length,
  };
}

export interface PrintingReport {
  days: number;
  entries: number;
  exits: number;
  stockTotal: number;
  lowStock: PrintSupplyRow[];
  byCategory: Breakdown[];
  bySupply: Array<{
    name: string;
    category: string;
    unit: string;
    entries: number;
    exits: number;
    stock: number;
    min_stock: number;
  }>;
  byPrinter: Array<{ name: string; kind: string; exits: number; movements: number; last_at: string | null }>;
  byMonth: Array<{ month: string; entries: number; exits: number }>;
  movements: SupplyMovementRow[];
}

/** Consumo e reposição de insumos no período (em dias; 0 = todo o histórico). */

export function getPrintingReport(days: number, options: SupplyQueryOptions = {}): PrintingReport {
  const movements = listSupplyMovements({ days, limit: 20000, ...options }).filter(
    isEffectiveMovement,
  );
  const supplies = listPrintSupplies(options);
  const printers = listPrinters(options);

  const entries = movements
    .filter((movement) => movement.kind === "entrada")
    .reduce((sum, movement) => sum + movement.quantity, 0);
  const exits = movements
    .filter((movement) => movement.kind === "saida")
    .reduce((sum, movement) => sum + movement.quantity, 0);

  const bySupply = supplies.map((supply) => {
    const own = movements.filter((movement) => movement.supply_id === supply.id);
    return {
      name: supply.name,
      category: supply.category,
      unit: supply.unit,
      entries: own
        .filter((movement) => movement.kind === "entrada")
        .reduce((sum, movement) => sum + movement.quantity, 0),
      exits: own
        .filter((movement) => movement.kind === "saida")
        .reduce((sum, movement) => sum + movement.quantity, 0),
      stock: supply.stock,
      min_stock: supply.min_stock,
    };
  });

  const categoryExits = new Map<string, number>();
  for (const movement of movements) {
    if (movement.kind !== "saida") continue;
    const label = supplyCategoryLabel(movement.category);
    categoryExits.set(label, (categoryExits.get(label) ?? 0) + movement.quantity);
  }
  const byCategory = [...categoryExits.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));

  const byPrinter = printers
    .map((printer) => {
      const own = movements.filter((movement) => movement.printer_id === printer.id);
      return {
        name: printer.name,
        kind: printer.kind,
        movements: own.length,
        exits: own
          .filter((movement) => movement.kind === "saida")
          .reduce((sum, movement) => sum + movement.quantity, 0),
        last_at: own[0]?.created_at ?? null,
      };
    })
    .filter((printer) => printer.movements > 0)
    .sort((a, b) => b.exits - a.exits || a.name.localeCompare(b.name, "pt-BR"));

  const months = new Map<string, { entries: number; exits: number }>();
  for (const movement of movements) {
    const month = movement.created_at.slice(0, 7);
    const bucket = months.get(month) ?? { entries: 0, exits: 0 };
    if (movement.kind === "entrada") bucket.entries += movement.quantity;
    else bucket.exits += movement.quantity;
    months.set(month, bucket);
  }
  const byMonth = [...months.entries()]
    .map(([month, totals]) => ({ month, ...totals }))
    .sort((a, b) => b.month.localeCompare(a.month));

  return {
    days,
    entries,
    exits,
    stockTotal: supplies.reduce((sum, supply) => sum + supply.stock, 0),
    lowStock: supplies.filter((supply) => supply.stock <= supply.min_stock),
    byCategory,
    bySupply,
    byPrinter,
    byMonth,
    movements,
  };
}

/** Larguras de coluna salvas pelo usuário, agrupadas por lista (rota + tabela). */
