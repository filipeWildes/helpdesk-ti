import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { ACTIVITY_KINDS, listActivityLogs } from "@/lib/activity";
import {
  Card,
  ListHeader,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  buttonSuccess,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { formatDateTime, ticketCode } from "@/lib/types";

const PATH = "/relatorios/logs";

function kindLabel(value: string): string {
  return ACTIVITY_KINDS.find((kind) => kind.value === value)?.label ?? value;
}

/** Relatório do log geral do sistema: o mesmo histórico da auditoria, com filtros. */
export default async function ActivityLogReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const q = text("q").trim();
  const kind = text("tipo");
  const from = text("de");
  const to = text("ate");

  const logs = listActivityLogs({
    q,
    kind,
    from: from ? new Date(`${from}T00:00:00-03:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999-03:00`).toISOString() : undefined,
    limit: 300,
  });

  const search = new URLSearchParams();
  for (const key of ["q", "tipo", "de", "ate"]) {
    const value = text(key);
    if (value) search.set(key, value);
  }
  const suffix = search.size ? `?${search.toString()}` : "";

  const counts = new Map<string, number>();
  for (const log of logs) counts.set(log.kind, (counts.get(log.kind) ?? 0) + 1);
  const kinds = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const hasFilters = Boolean(q || kind || from || to);

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Relatório de log geral do sistema"
        subtitle="Todas as alterações registradas no sistema, com tipo, ação, pessoa e contexto."
        action={
          <div className="flex flex-wrap gap-2">
            <a href={`/relatorios/logs/excel${suffix}`} className={buttonPrimary}>
              <Icon name="relatorio" className="h-4 w-4" />
              Gerar relatório
            </a>
            {/* Link do Next trata a resposta do CSV como página e trava o próximo download. */}
            <a href={`/relatorios/logs/exportar${suffix}`} download className={buttonSuccess}>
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
            <label className={labelClass} htmlFor="log-q">
              Buscar
            </label>
            <input
              id="log-q"
              name="q"
              defaultValue={q}
              placeholder="Resumo, pessoa, equipamento ou fila…"
              className={`${inputClass} w-64`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="log-tipo">
              Tipo
            </label>
            <select id="log-tipo" name="tipo" defaultValue={kind} className={`${inputClass} w-48`}>
              <option value="">Todos</option>
              {ACTIVITY_KINDS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="log-de">
              De
            </label>
            <input id="log-de" name="de" type="date" defaultValue={from} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="log-ate">
              Até
            </label>
            <input id="log-ate" name="ate" type="date" defaultValue={to} className={inputClass} />
          </div>
          <button type="submit" className={buttonSecondary}>
            Atualizar
          </button>
          {hasFilters ? (
            <Link href={PATH} className="text-sm font-medium text-slate-500 hover:text-slate-700">
              Limpar filtros
            </Link>
          ) : null}
          <p className="ml-auto max-w-sm text-xs text-slate-500">
            O Excel sai com a logo e as cores da empresa; o CSV traz os eventos puros.
          </p>
        </form>
      </Card>

      {kinds.length ? (
        <Card className="mb-5 overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold text-slate-900">Resumo por tipo</h2>
            <p className="text-xs text-slate-500">Eventos encontrados com os filtros atuais.</p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 px-5 py-3 text-sm text-slate-600">
            {kinds.map(([value, count]) => (
              <span key={value} className="inline-flex items-center gap-2">
                <span className="font-semibold text-slate-800">{kindLabel(value)}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {count}
                </span>
              </span>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Eventos registrados"
          hint="Registro preservado no banco, com o responsável e o contexto de cada alteração."
          count={`${logs.length} ${logs.length === 1 ? "evento" : "eventos"}${
            logs.length === 300 ? " · exibindo os 300 mais recentes" : ""
          }`}
        />

        {logs.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">
                    Nº
                  </th>
                  <th data-column="quando" className="px-5 py-3">Quando</th>
                  <th data-column="tipo" className="px-3 py-3">Tipo</th>
                  <th data-column="acao" className="px-3 py-3">Ação</th>
                  <th data-column="evento" className="px-3 py-3">Evento</th>
                  <th data-column="quem" className="px-3 py-3">Quem</th>
                  <th data-column="contexto" className="px-5 py-3">Contexto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="align-middle hover:bg-slate-50">
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="quando" className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td data-column="tipo" className="px-3 py-3 text-xs text-slate-600">
                      {kindLabel(log.kind)}
                    </td>
                    <td data-column="acao" className="px-3 py-3 text-xs font-medium text-slate-600">
                      {log.action}
                    </td>
                    <td data-column="evento" className="max-w-[20rem] px-3 py-3">
                      <span className="block truncate font-medium text-slate-800" title={log.summary}>
                        {log.summary}
                      </span>
                    </td>
                    <td data-column="quem" className="px-3 py-3 text-slate-600">
                      {log.actor_name || "Sistema"}
                    </td>
                    <td data-column="contexto" className="px-5 py-3 text-xs text-slate-500">
                      {log.ticket_id ? (
                        <Link
                          href={`/chamados/${log.ticket_id}`}
                          className="block font-medium text-indigo-600 hover:text-indigo-500"
                        >
                          {ticketCode(log.ticket_id)}
                        </Link>
                      ) : null}
                      {log.equipment_name ? <p>{log.equipment_name}</p> : null}
                      {log.user_name ? <p>Usuário: {log.user_name}</p> : null}
                      {log.team_name ? <p>Fila: {log.team_name}</p> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-700">Nenhum evento encontrado</p>
            <p className="mt-1 text-sm text-slate-500">
              Ajuste os filtros ou aguarde novas movimentações no sistema.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}
