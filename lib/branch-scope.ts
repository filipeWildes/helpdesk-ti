/**
 * Recorte por filial de responsabilidade do técnico.
 *
 * O administrador enxerga tudo; o técnico enxerga apenas chamados, equipamentos,
 * impressoras e insumos das filiais em que é técnico responsável (a primeira da
 * lista é a principal, usada na atribuição automática).
 */

import { getDb } from "./db";
import type { UserRow } from "./types";

/** Filiais pelas quais o técnico responde (vazio para os demais papéis). */
export function technicianBranchIds(user: Pick<UserRow, "id" | "role">): number[] {
  if (user.role !== "agente") return [];
  const rows = getDb()
    .prepare("SELECT branch_id FROM branch_technicians WHERE user_id = ? ORDER BY position, branch_id")
    .all(user.id) as Array<{ branch_id: number }>;
  return rows.map((row) => row.branch_id);
}

/**
 * Escopo de consulta:
 * - `null` → sem restrição (administrador; o solicitante já tem o recorte próprio);
 * - `[]` → técnico sem filial: não enxerga nada;
 * - `[...]` → apenas essas filiais.
 */
export function branchScope(user: Pick<UserRow, "id" | "role">): number[] | null {
  return user.role === "agente" ? technicianBranchIds(user) : null;
}

/** Cláusula SQL para o recorte. Lista vazia nunca retorna registros. */
export function branchIn(
  column: string,
  ids: number[],
): { sql: string; params: number[] } {
  if (!ids.length) return { sql: "0", params: [] };
  return { sql: `${column} IN (${ids.map(() => "?").join(",")})`, params: [...ids] };
}

/** Filtra registros com `branch_id` pelo escopo (fora do escopo ou sem filial saem). */
export function inBranchScope<T extends { branch_id: number | null }>(
  rows: T[],
  scope: number[] | null,
): T[] {
  if (!scope) return rows;
  return rows.filter((row) => row.branch_id !== null && scope.includes(row.branch_id));
}

/** Um registro de determinada filial está no escopo do usuário? */
export function canAccessBranch(
  user: Pick<UserRow, "id" | "role">,
  branchId: number | null | undefined,
): boolean {
  const scope = branchScope(user);
  if (!scope) return true;
  return branchId !== null && branchId !== undefined && scope.includes(branchId);
}
