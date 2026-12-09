import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { getReport, type Breakdown } from "@/lib/queries";
import { type TicketListItem } from "@/lib/types";
import {
  Card,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  buttonSuccess,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";

const PERIODS: Array<{ value: number; label: string }> = [
  { value: 7, label: "Últimos 7 dias" },
  { value: 30, label: "Últimos 30 dias" },
  { value: 90, label: "Últimos 90 dias" },
  { value: 365, label: "Últimos 12 meses" },
  { value: 0, label: "Todo o histórico" },
];

function BreakdownTable({ title, items }: { title: string; items: Breakdown[] }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 px-5 py-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{total} chamados no período</p>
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
        <p className="px-5 py-4 text-sm text-slate-500">Sem dados no período.</p>
      )}
    </Card>
  );
}

function ticketRows(tickets: TicketListItem[]) {
  return tickets.slice(0, 8);
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  const requested = Number(params.dias ?? 30);
  const days = PERIODS.some((period) => period.value === requested) ? requested : 30;
  // Técnico: apenas os chamados das filiais pelas quais responde.
  const scope = branchScope(user);
  const report = getReport(days, scope ? { branchIds: scope } : undefined);
  const periodLabel = PERIODS.find((period) => period.value === days)?.label ?? "";

  return (
    <>
      <PageHeader
        title="Relatórios"
        subtitle={`Indicadores de atendimento${scope ? " da sua filial" : ""} · ${periodLabel.toLowerCase()}`}
        action={
          <div className="flex flex-wrap gap-2">
            <a href={`/relatorios/chamados/excel?dias=${days}`} className={buttonPrimary}>
              <Icon name="relatorio" className="h-4 w-4" />
              Gerar relatório
            </a>
            {/* Link do Next trata a resposta do CSV como página e trava o próximo download. */}
            <a href={`/relatorios/chamados/exportar?dias=${days}`} download className={buttonSuccess}>
              <Icon name="relatorio" className="h-4 w-4" />
              Exportar CSV
            </a>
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
            <select id="dias" name="dias" defaultValue={String(days)} className={`${inputClass} w-56`}>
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
            <Link href="/relatorios/chamados" className="text-sm font-medium text-slate-500 hover:text-slate-700">
              Limpar filtro
            </Link>
          ) : null}
          <p className="ml-auto max-w-sm text-xs text-slate-500">
            Considera os chamados abertos no período. O Excel sai com a logo e as cores da empresa;
            o CSV traz a lista completa com status, prioridade, fila, categoria, setor, equipamento
            e datas.
          </p>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <BreakdownTable title="Por status" items={report.byStatus} />
        <BreakdownTable title="Por prioridade" items={report.byPriority} />
        <BreakdownTable title="Por categoria" items={report.byCategory} />
        <BreakdownTable title="Por fila" items={report.byTeam} />
        <BreakdownTable title="Por canal" items={report.byChannel} />
        <BreakdownTable title="Por setor" items={report.bySector} />
        <BreakdownTable title="Por solicitante" items={report.byUser} />
        <BreakdownTable title="Por equipamento" items={report.byEquipment} />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Últimos chamados do período</h2>
            <p className="text-xs text-slate-500">Prévia das 8 aberturas mais recentes.</p>
          </div>
        </div>
        {report.tickets.length ? (
          <div className="table-scroll overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">Chamado</th>
                  <th className="px-3 py-3">Abertura</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Fila</th>
                  <th className="px-3 py-3">Solicitante</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ticketRows(report.tickets).map((ticket) => (
                  <tr key={ticket.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <Link
                        href={`/chamados/${ticket.id}`}
                        className="font-medium text-slate-800 hover:text-indigo-700"
                      >
                        #{ticket.id} · {ticket.subject}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">
                      {new Intl.DateTimeFormat("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                        timeZone: "America/Sao_Paulo",
                      }).format(new Date(ticket.created_at))}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{ticket.status}</td>
                    <td className="px-3 py-3 text-slate-600">{ticket.team_name ?? "Sem fila"}</td>
                    <td className="px-3 py-3 text-slate-600">{ticket.requester_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-6 text-sm text-slate-500">Nenhum chamado no período.</p>
        )}
      </Card>
    </>
  );
}
