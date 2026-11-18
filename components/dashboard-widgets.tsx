import { Card } from "./ui";
import type { Breakdown, InventoryDashboard } from "@/lib/queries";

export const slaColors: Record<string, string> = {
  Violado: "bg-rose-500",
  "Em risco": "bg-amber-500",
  Cumprido: "bg-emerald-500",
  "No prazo": "bg-sky-500",
};

/** Cartão de distribuição usado pelos painéis no modo Dashboard. */
export function BreakdownCard({
  title,
  hint,
  items,
  tone,
}: {
  title: string;
  hint: string;
  items: Breakdown[];
  tone?: Record<string, string>;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  const total = items.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card className="dashboard-card flex h-full flex-col overflow-hidden p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">{hint}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          {total}
        </span>
      </div>

      {items.length ? (
        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
          {items.slice(0, 8).map((item) => (
            <div key={item.label}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate font-medium text-slate-700">{item.label}</span>
                <span className="shrink-0 text-slate-500">{item.value}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${tone?.[item.label] ?? "bg-indigo-500"}`}
                  style={{ width: `${Math.max(6, (item.value / max) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">Nenhum registro encontrado.</p>
      )}
    </Card>
  );
}

/** Cartão de estoque de insumos, no mesmo enquadramento dos demais quadros. */
export function SupplyCard({ inventory }: { inventory: InventoryDashboard }) {
  return (
    <Card className="dashboard-card flex h-full flex-col overflow-y-auto p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">Insumos de impressão</h2>
          <p className="text-xs text-slate-500">Estoque, consumo e itens para repor</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            inventory.lowStock.length
              ? "bg-amber-500 text-white ring-1 ring-inset ring-amber-600"
              : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {inventory.lowStock.length} em reposição
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">Itens cadastrados</dt>
          <dd className="mt-1 text-xl font-semibold text-slate-900">{inventory.suppliesTotal}</dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">Saldo total</dt>
          <dd className="mt-1 text-xl font-semibold text-slate-900">{inventory.stockTotal}</dd>
        </div>
      </dl>

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Reposição necessária
        </p>
        {inventory.lowStock.length ? (
          <ul className="mt-2 space-y-2">
            {inventory.lowStock.slice(0, 5).map((supply) => (
              <li key={supply.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-slate-700">{supply.name}</span>
                <span className="shrink-0 font-medium text-amber-700">
                  {supply.stock}/{supply.min_stock}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Todos os insumos estão acima do mínimo.</p>
        )}
      </div>

      <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
        Consumo nos últimos 30 dias: <strong className="text-slate-700">{inventory.consumed30}</strong>
      </p>
    </Card>
  );
}
