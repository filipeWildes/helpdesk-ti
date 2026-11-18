import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getPrintingReport, type Breakdown } from "@/lib/queries";
import {
  Card,
  PageHeader,
  StatCard,
  buttonSecondary,
  buttonSuccess,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import {
  formatDateTime,
  printerKindLabel,
  supplyCategoryLabel,
  supplyUnitLabel,
} from "@/lib/types";

const PERIODS: Array<{ value: number; label: string }> = [
  { value: 7, label: "Últimos 7 dias" },
  { value: 30, label: "Últimos 30 dias" },
  { value: 90, label: "Últimos 90 dias" },
  { value: 365, label: "Últimos 12 meses" },
  { value: 0, label: "Todo o histórico" },
];

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function monthLabel(month: string): string {
  const [year, value] = month.split("-");
  return `${MONTHS[Number(value) - 1] ?? value}/${year}`;
}

function BreakdownTable({
  title,
  hint,
  items,
}: {
  title: string;
  hint: string;
  items: Breakdown[];
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 px-5 py-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{hint}</p>
      </div>
      {items.length ? (
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.label} className="hover:bg-slate-50">
                <td className="px-5 py-2 text-slate-700">{item.label}</td>
                <td className="px-3 py-2 text-right font-medium text-slate-800">{item.value}</td>
                <td className="w-20 px-5 py-2 text-right text-xs text-slate-500">
                  {total ? `${Math.round((item.value / total) * 100)}%` : "0%"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="px-5 py-4 text-sm text-slate-500">Sem saídas no período.</p>
      )}
    </Card>
  );
}

export default async function PrintingReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const requested = Number(params.dias ?? 30);
  const days = PERIODS.some((period) => period.value === requested) ? requested : 30;
  const report = getPrintingReport(days);
  const periodLabel = PERIODS.find((period) => period.value === days)?.label ?? "";
  const movements = report.movements.slice(0, 30);

  return (
    <>
      <PageHeader
        title="Relatórios de insumos"
        subtitle={`Consumo e reposição de impressão · ${periodLabel.toLowerCase()}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/relatorios/insumos/exportar?dias=${days}`}
              className={buttonSuccess}
            >
              <Icon name="relatorio" className="h-4 w-4" />
              Baixar CSV
            </Link>
            <Link href="/relatorios" className={buttonSecondary}>
              <Icon name="voltar" className="h-4 w-4" />
              Relatórios
            </Link>
          </div>
        }
      />

      <Card className="mb-5 p-4">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div>
            <label className={labelClass} htmlFor="dias">
              Período
            </label>
            <select
              id="dias"
              name="dias"
              defaultValue={String(days)}
              className={`${inputClass} w-56`}
            >
              {PERIODS.map((period) => (
                <option key={period.value} value={period.value}>
                  {period.label}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={buttonSecondary}>
            Atualizar
          </button>
          {days !== 30 ? (
            <Link href="/relatorios/insumos" className="text-sm font-medium text-slate-500 hover:text-slate-700">
              Limpar filtro
            </Link>
          ) : null}
          <p className="ml-auto max-w-sm text-xs text-slate-500">
            Considera as movimentações registradas no período. O CSV traz cada entrada e saída com
            insumo, impressora, responsável e observação.
          </p>
        </form>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Entradas no período"
          value={report.entries}
          hint="Itens recebidos no estoque"
          icon="novo"
          tone="emerald"
        />
        <StatCard
          label="Saídas no período"
          value={report.exits}
          hint={`${report.movements.length} movimentações registradas`}
          icon="impressao"
          tone="indigo"
        />
        <StatCard
          label="Saldo em estoque"
          value={report.stockTotal}
          hint="Soma dos saldos atuais de todos os insumos"
          icon="filas"
          tone="sky"
        />
        <StatCard
          label="Abaixo do mínimo"
          value={report.lowStock.length}
          hint={
            report.lowStock.length
              ? report.lowStock.map((supply) => supply.name).join(", ")
              : "Nenhuma reposição pendente"
          }
          icon="alerta"
          tone={report.lowStock.length ? "amber" : "emerald"}
        />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <BreakdownTable
          title="Saídas por categoria"
          hint="Quantidade consumida no período"
          items={report.byCategory}
        />
        <Card className="overflow-hidden md:col-span-1 xl:col-span-2">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold text-slate-900">Consumo por insumo</h2>
            <p className="text-xs text-slate-500">Entradas, saídas e saldo atual.</p>
          </div>
          {report.bySupply.length ? (
            <div className="table-scroll overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-2">Insumo</th>
                    <th className="px-3 py-2">Categoria</th>
                    <th className="px-3 py-2 text-right">Entradas</th>
                    <th className="px-3 py-2 text-right">Saídas</th>
                    <th className="px-5 py-2 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.bySupply.map((supply) => (
                    <tr key={supply.name} className="hover:bg-slate-50">
                      <td className="px-5 py-2 text-slate-700">{supply.name}</td>
                      <td className="px-3 py-2 text-slate-500">
                        {supplyCategoryLabel(supply.category)}
                      </td>
                      <td className="px-3 py-2 text-right text-emerald-700">{supply.entries}</td>
                      <td className="px-3 py-2 text-right text-slate-700">{supply.exits}</td>
                      <td className="px-5 py-2 text-right font-medium text-slate-800">
                        {supply.stock} {supplyUnitLabel(supply.unit).toLowerCase()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-4 text-sm text-slate-500">Nenhum insumo cadastrado.</p>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold text-slate-900">Consumo por impressora</h2>
            <p className="text-xs text-slate-500">Saídas vinculadas a cada equipamento.</p>
          </div>
          {report.byPrinter.length ? (
            <div className="table-scroll overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-2">Impressora</th>
                    <th className="px-3 py-2">Tipo</th>
                    <th className="px-3 py-2 text-right">Saídas</th>
                    <th className="px-5 py-2">Última</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.byPrinter.map((printer) => (
                    <tr key={printer.name} className="hover:bg-slate-50">
                      <td className="px-5 py-2 text-slate-700">{printer.name}</td>
                      <td className="px-3 py-2 text-xs text-slate-500">
                        {printerKindLabel(printer.kind)}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-slate-800">
                        {printer.exits}
                      </td>
                      <td className="whitespace-nowrap px-5 py-2 text-xs text-slate-500">
                        {printer.last_at ? formatDateTime(printer.last_at) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-4 text-sm text-slate-500">
              Nenhuma saída vinculada a impressoras no período.
            </p>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold text-slate-900">Movimento por mês</h2>
            <p className="text-xs text-slate-500">Entradas e saídas registradas no período.</p>
          </div>
          {report.byMonth.length ? (
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2">Mês</th>
                  <th className="px-3 py-2 text-right">Entradas</th>
                  <th className="px-5 py-2 text-right">Saídas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.byMonth.map((month) => (
                  <tr key={month.month} className="hover:bg-slate-50">
                    <td className="px-5 py-2 text-slate-700">{monthLabel(month.month)}</td>
                    <td className="px-3 py-2 text-right text-emerald-700">{month.entries}</td>
                    <td className="px-5 py-2 text-right text-slate-700">{month.exits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-5 py-4 text-sm text-slate-500">Sem movimentações no período.</p>
          )}
        </Card>
      </div>

      {report.lowStock.length ? (
        <Card className="mt-6 overflow-hidden border-amber-200">
          <div className="border-b border-amber-200 bg-amber-50 px-5 py-3">
            <h2 className="font-semibold text-amber-900">Reposição necessária</h2>
            <p className="text-xs text-amber-800">
              Insumos com saldo igual ou abaixo do estoque mínimo.
            </p>
          </div>
          <table className="min-w-full divide-y divide-amber-100 text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-amber-800">
                <th className="px-5 py-2">Insumo</th>
                <th className="px-3 py-2">Categoria</th>
                <th className="px-3 py-2 text-right">Saldo</th>
                <th className="px-5 py-2 text-right">Mínimo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-amber-100">
              {report.lowStock.map((supply) => (
                <tr key={supply.id} className="bg-white">
                  <td className="px-5 py-2 font-medium text-slate-800">{supply.name}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {supplyCategoryLabel(supply.category)}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-amber-700">
                    {supply.stock} {supplyUnitLabel(supply.unit).toLowerCase()}
                  </td>
                  <td className="px-5 py-2 text-right text-slate-600">{supply.min_stock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Movimentações do período</h2>
            <p className="text-xs text-slate-500">Prévia das 30 mais recentes.</p>
          </div>
          <Link
            href={`/relatorios/insumos/exportar?dias=${days}`}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Exportar lista completa
          </Link>
        </div>
        {movements.length ? (
          <div className="table-scroll overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">Data</th>
                  <th className="px-3 py-3">Tipo</th>
                  <th className="px-3 py-3">Insumo</th>
                  <th className="px-3 py-3">Qtd.</th>
                  <th className="px-3 py-3">Impressora</th>
                  <th className="px-3 py-3">Responsável</th>
                  <th className="px-5 py-3">Observação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((movement) => (
                  <tr key={movement.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                      {formatDateTime(movement.created_at)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                          movement.kind === "entrada"
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-indigo-50 text-indigo-700 ring-indigo-200"
                        }`}
                      >
                        {movement.kind === "entrada" ? "Entrada" : "Saída"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-700">{movement.supply_name}</td>
                    <td className="px-3 py-3 text-slate-700">
                      {movement.quantity} {supplyUnitLabel(movement.unit).toLowerCase()}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{movement.printer_name ?? "—"}</td>
                    <td className="px-3 py-3 text-slate-600">{movement.actor_name ?? "—"}</td>
                    <td className="px-5 py-3 text-slate-600">{movement.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-6 text-sm text-slate-500">Nenhuma movimentação no período.</p>
        )}
      </Card>
    </>
  );
}
