import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { clearActivityLogAction } from "@/lib/actions";
import { ConfirmAction } from "@/components/confirm-action";
import {
  ACTIVITY_KINDS,
  listActivityActions,
  listActivityLogs,
  type ActivityKind,
} from "@/lib/activity";
import { listEquipment, listPriorities, listTeams, listUsers } from "@/lib/queries";
import { Card, PageHeader, buttonPrimary, buttonSecondary, inputClass, labelClass } from "@/components/ui";
import { Icon } from "@/components/icons";
import { ColumnPicker, ListToolbar } from "@/components/list-toolbar";
import { formatDateTime, ticketCode } from "@/lib/types";

const kindStyles: Record<ActivityKind, string> = {
  chamado: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  mensagem: "bg-sky-50 text-sky-700 ring-sky-200",
  equipamento: "bg-violet-50 text-violet-700 ring-violet-200",
  estoque: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  usuario: "bg-amber-50 text-amber-700 ring-amber-200",
  setor: "bg-cyan-50 text-cyan-700 ring-cyan-200",
  fila: "bg-slate-100 text-slate-700 ring-slate-200",
  insumo: "bg-teal-50 text-teal-700 ring-teal-200",
  sessao: "bg-slate-100 text-slate-600 ring-slate-200",
  sistema: "bg-rose-50 text-rose-700 ring-rose-200",
};

function kindLabel(value: string): string {
  return ACTIVITY_KINDS.find((kind) => kind.value === value)?.label ?? value;
}

function parseId(value: string | string[] | undefined): number | undefined {
  if (typeof value !== "string") return undefined;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

export default async function ActivityLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const kind = text("tipo");
  const action = text("acao");
  const priority = text("prioridade");
  const from = text("de");
  const to = text("ate");
  const teamParam = text("fila");
  const teamId = teamParam === "sem" ? ("none" as const) : parseId(teamParam);
  const actorId = parseId(params.autor);
  const userId = parseId(params.usuario);
  const equipmentId = parseId(params.equipamento);
  const ticketId = parseId(params.chamado);

  const logs = listActivityLogs({
    q: text("q"),
    kind,
    action,
    actorId,
    userId,
    equipmentId,
    teamId,
    priority,
    ticketId,
    from: from ? new Date(`${from}T00:00:00-03:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999-03:00`).toISOString() : undefined,
    limit: 300,
  });

  const users = listUsers();
  const teams = listTeams();
  const equipment = listEquipment();
  const priorities = listPriorities();
  const priorityNames = new Map(priorities.map((item) => [item.slug, item.name]));
  const actions = listActivityActions();
  const hasFilters = Boolean(
      kind ||
      action ||
      priority ||
      from ||
      to ||
      teamParam ||
      actorId ||
      userId ||
      equipmentId ||
      ticketId,
  );
  const activeCount = [kind, action, priority, from, to, teamParam, actorId, userId, equipmentId, ticketId].filter(Boolean).length;
  // O CSV sai com os mesmos filtros aplicados na tela.
  const exportParams = new URLSearchParams();
  for (const key of ["q", "tipo", "acao", "autor", "usuario", "equipamento", "fila", "prioridade", "chamado", "de", "ate"]) {
    const value = text(key);
    if (value) exportParams.set(key, value);
  }

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Log geral do sistema"
        subtitle="Histórico de chamados, mensagens, equipamentos, estoque, usuários e demais alterações."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/admin/logs/exportar${exportParams.size ? `?${exportParams.toString()}` : ""}`}
              download
              className={buttonSecondary}
            >
              <Icon name="relatorio" className="h-4 w-4" />
              Exportar log
            </a>
            {user.is_primary === 1 ? (
            <ConfirmAction
              action={clearActivityLogAction}
              fields={{}}
              label="Limpar log"
              title="Limpar log geral"
              description="Remove todos os eventos registrados no log do sistema."
              confirmLabel="Limpar log"
              warning="Todos os eventos do log geral serão apagados e esta ação não pode ser desfeita. Apenas o registro desta limpeza permanece no histórico."
              icon="excluir"
              variant="secondary"
              triggerClass="inline-flex items-center gap-2 border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
            />
            ) : null}
          </div>
        }
      />

      {params.erro === "permissao" ? (
        <div className="alert-inline alert-inline-error">
          Apenas o administrador primário pode limpar o log.
        </div>
      ) : null}
      {params.ok === "limpo" ? (
        <div className="alert-inline alert-inline-success">
          Log limpo. Apenas o registro desta limpeza permanece no histórico.
        </div>
      ) : null}

      <ListToolbar
        q={text("q")}
        placeholder="Buscar por resumo, pessoa, equipamento ou fila…"
        activeCount={activeCount}
        clearHref="/admin/logs"
        right={
          <ColumnPicker
            columns={[
              { key: "quando", label: "Quando" },
              { key: "tipo", label: "Tipo" },
              { key: "acao", label: "Ação" },
              { key: "evento", label: "Evento" },
              { key: "detalhe", label: "Detalhe" },
              { key: "quem", label: "Quem" },
              { key: "contexto", label: "Contexto" },
            ]}
          />
        }
      >
          <div>
            <label className={labelClass} htmlFor="log-tipo">
              Tipo
            </label>
            <select id="log-tipo" name="tipo" defaultValue={kind} className={inputClass}>
              <option value="">Todos</option>
              {ACTIVITY_KINDS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="log-acao">
              Ação
            </label>
            <select id="log-acao" name="acao" defaultValue={action} className={inputClass}>
              <option value="">Todas</option>
              {actions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="log-autor">
              Quem executou
            </label>
            <select id="log-autor" name="autor" defaultValue={actorId ?? ""} className={inputClass}>
              <option value="">Todos</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="log-usuario">
              Usuário afetado
            </label>
            <select id="log-usuario" name="usuario" defaultValue={userId ?? ""} className={inputClass}>
              <option value="">Todos</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="log-equipamento">
              Equipamento
            </label>
            <select
              id="log-equipamento"
              name="equipamento"
              defaultValue={equipmentId ?? ""}
              className={inputClass}
            >
              <option value="">Todos</option>
              {equipment.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.asset_tag ? ` · ${item.asset_tag}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="log-fila">
              Fila
            </label>
            <select id="log-fila" name="fila" defaultValue={teamParam} className={inputClass}>
              <option value="">Todas</option>
              <option value="sem">Sem fila</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="log-prioridade">
              Prioridade
            </label>
            <select
              id="log-prioridade"
              name="prioridade"
              defaultValue={priority}
              className={inputClass}
            >
              <option value="">Todas</option>
              {priorities.map((item) => (
                <option key={item.id} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="log-chamado">
              Chamado
            </label>
            <input
              id="log-chamado"
              name="chamado"
              type="number"
              min={1}
              defaultValue={ticketId ?? ""}
              placeholder="Ex.: 12"
              className={inputClass}
            />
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
      </ListToolbar>

      <p className="mb-3 text-sm text-slate-500">
        {logs.length === 1 ? "1 evento encontrado" : `${logs.length} eventos encontrados`}
        {logs.length === 300 ? " · exibindo os 300 mais recentes" : ""}
      </p>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {logs.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="quando" className="px-5 py-3">Quando</th>
                  <th data-column="tipo" className="px-3 py-3">Tipo</th>
                  <th data-column="acao" className="px-3 py-3">Ação</th>
                  <th data-column="evento" className="px-3 py-3">Evento</th>
                  <th data-column="detalhe" className="px-3 py-3">Detalhe</th>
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
                    <td data-column="tipo" className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                          kindStyles[log.kind] ?? kindStyles.sistema
                        }`}
                      >
                        {kindLabel(log.kind)}
                      </span>
                    </td>
                    <td data-column="acao" className="px-3 py-3 text-xs font-medium text-slate-600">
                      {log.action}
                    </td>
                    <td data-column="evento" className="max-w-[18rem] px-3 py-3">
                      <p className="truncate font-medium text-slate-800" title={log.summary}>
                        {log.summary}
                      </p>
                    </td>
                    <td data-column="detalhe" className="max-w-[22rem] px-3 py-3 text-xs text-slate-500">
                      {log.detail ? (
                        <span className="block truncate" title={log.detail}>
                          {log.detail}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td data-column="quem" className="px-3 py-3 text-slate-600">{log.actor_name || "Sistema"}</td>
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
                      {log.priority ? (
                        <p>Prioridade: {priorityNames.get(log.priority) ?? log.priority}</p>
                      ) : null}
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
