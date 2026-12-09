/**
 * Regra de cores do saldo de insumos:
 * - saldo < mínimo: vermelho
 * - saldo <= mínimo + 1: laranja
 * - acima disso: verde
 */
export type StockTone = "low" | "warning" | "ok";

export function stockTone(stock: number, minStock: number): StockTone {
  if (stock < minStock) return "low";
  if (stock <= minStock + 1) return "warning";
  return "ok";
}

const BADGE_CLASSES: Record<StockTone, string> = {
  low: "bg-rose-50 text-rose-700 ring-rose-200",
  warning: "bg-amber-50 text-amber-700 ring-amber-200",
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

const TEXT_CLASSES: Record<StockTone, string> = {
  low: "text-rose-700",
  warning: "text-amber-700",
  ok: "text-emerald-700",
};

/** Classes do selo (fundo + texto + anel) usado nas listas de insumos. */
export function stockBadgeClass(stock: number, minStock: number): string {
  return BADGE_CLASSES[stockTone(stock, minStock)];
}

/** Classes apenas de cor do texto, para tabelas e resumos. */
export function stockTextClass(stock: number, minStock: number): string {
  return TEXT_CLASSES[stockTone(stock, minStock)];
}
