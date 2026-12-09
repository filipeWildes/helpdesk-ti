import { findFormOption } from "@/lib/queries";

const badgeBase =
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap";

/**
 * Prioridade é um item configurável do formulário: o rótulo vem do banco e a cor
 * acompanha o multiplicador de prazo (quanto menor, mais urgente).
 */
export function PriorityBadge({ priority, className = "" }: { priority: string; className?: string }) {
  const option = findFormOption("prioridade", priority);
  const factor = option?.factor ?? 1;
  const tone =
    factor <= 0.3
      ? "bg-rose-50 text-rose-700 ring-rose-200"
      : factor <= 0.6
        ? "bg-orange-50 text-orange-700 ring-orange-200"
        : factor <= 1.1
          ? "bg-sky-50 text-sky-700 ring-sky-200"
          : "bg-slate-100 text-slate-600 ring-slate-200";

  return (
    <span className={`${badgeBase} ${tone} ${className}`.trim()}>{option?.name ?? priority}</span>
  );
}
