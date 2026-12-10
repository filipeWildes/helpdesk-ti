import Link from "next/link";
import { optionName } from "@/lib/queries";
import { deleteTicketAction } from "@/lib/actions";
import { ticketSlaSummary } from "@/lib/sla";
import {
  formatDateTime,
  formatRelative,
  ticketCode,
  type Role,
  type TicketListItem,
} from "@/lib/types";
import { PriorityBadge } from "./priority-badge";
import { SlaBadge, StatusBadge } from "./ui";
import { EntityPhoto } from "./images";
import { Icon } from "./icons";
import { ConfirmAction } from "./confirm-action";

/**
 * Tabela de chamados com colunas configuráveis. A coluna "Chamado" é fixa; as demais
 * vêm das preferências do usuário (SLA só existe para administradores).
 */
export function TicketTable({
  tickets,
  columns,
  fill = false,
  role,
  userId,
}: {
  tickets: TicketListItem[];
  columns: string[];
  fill?: boolean;
  /** Papel de quem está vendo a lista; sem ele a coluna de ações não aparece. */
  role?: Role;
  userId?: number;
}) {
  const show = (key: string) => columns.includes(key);
  // Edição e exclusão seguem as mesmas regras da tela do chamado: administrador
  // em qualquer chamado; técnico apenas nos que assumiu.
  const showActions = role === "admin" || role === "agente";
  const canManage = (ticket: TicketListItem) =>
    role === "admin" || (role === "agente" && ticket.assignee_id === userId);

  return (
    <div className={`table-scroll overflow-x-auto ${fill ? "table-fill" : ""}`}>
      <table
        data-columns-table
        className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
      >
        <thead>
          <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
            <th data-column="imagem" data-sort="none" className="px-3 py-3 text-center">Imagem</th>
            <th data-column="chamado" className="px-5 py-3">Chamado</th>
            <th data-column="data" className="px-3 py-3">Data/hora</th>
            {show("status") ? <th data-column="status" className="px-3 py-3">Status</th> : null}
            {show("priority") ? <th data-column="priority" className="px-3 py-3">Prioridade</th> : null}
            {show("sla") ? <th data-column="sla" className="px-3 py-3">SLA</th> : null}
            {show("assignee") ? (
              <th data-column="assignee" className="hidden px-3 py-3 xl:table-cell">Responsável</th>
            ) : null}
            {show("requester") ? (
              <th data-column="requester" className="hidden px-3 py-3 2xl:table-cell">Solicitante</th>
            ) : null}
            {show("channel") ? (
              <th data-column="channel" className="hidden px-3 py-3 lg:table-cell">Canal</th>
            ) : null}
            {show("sector") ? (
              <th data-column="sector" className="hidden px-3 py-3 lg:table-cell">Setor</th>
            ) : null}
            {show("team") ? <th data-column="team" className="hidden px-3 py-3 md:table-cell">Fila</th> : null}
            {show("updated") ? (
              <th data-column="updated" className="px-5 py-3 text-right">Atualizado</th>
            ) : null}
            {showActions ? <th data-column="acoes" className="px-5 py-3">Ações</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tickets.map((ticket) => {
            const sla = show("sla") ? ticketSlaSummary(ticket) : null;
            return (
              <tr
                key={ticket.id}
                data-row-link
                className={`group cursor-pointer transition hover:bg-slate-50 ${
                  ticket.viewed === false ? "bg-indigo-50/40" : ""
                }`}
              >
                <td
                  data-column="numero"
                  data-row-number
                  className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                />
                <td data-column="imagem" className="px-3 py-3">
                  <EntityPhoto
                    path={ticket.attachment_path}
                    alt={ticket.attachment_name ?? ticket.subject}
                    size="md"
                  />
                </td>
                <td data-column="chamado" className="max-w-[26rem] px-5 py-3">
                  <div className="flex items-start gap-3">
                    <Link
                      href={`/chamados/${ticket.id}`}
                      data-row-link-target
                      className="block min-w-0"
                    >
                      <span className="font-mono text-xs text-slate-400">
                        {ticketCode(ticket.id)}
                      </span>
                      <span className="block truncate font-medium text-slate-800 group-hover:text-indigo-700">
                        {ticket.subject}
                      </span>
                      {ticket.viewed === false ? (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                          Não visualizado
                        </span>
                      ) : null}
                    </Link>
                  </div>
                </td>
                <td
                  data-column="data"
                  data-sort-value={ticket.created_at}
                  className="whitespace-nowrap px-3 py-3 text-xs text-slate-600"
                >
                  <span className="block font-medium text-slate-700">
                    {formatDateTime(ticket.created_at)}
                  </span>
                  {ticket.viewed === false ? (
                    <span className="mt-0.5 block text-[11px] font-semibold text-indigo-600">Novo</span>
                  ) : null}
                </td>
                {show("status") ? (
                  <td data-column="status" className="px-3 py-3 text-center">
                    <StatusBadge
                      status={ticket.status}
                      className="h-7 min-w-24 justify-center rounded-lg px-2.5 text-xs font-semibold"
                      labelClassName={
                        ticket.status === "aguardando"
                          ? "text-[9px] tracking-tight leading-none"
                          : undefined
                      }
                    />
                  </td>
                ) : null}
                {show("priority") ? (
                  <td data-column="priority" className="px-3 py-3 text-center">
                    <PriorityBadge
                      priority={ticket.priority}
                      className="h-7 min-w-24 justify-center rounded-lg px-2.5 text-xs font-semibold"
                    />
                  </td>
                ) : null}
                {sla ? (
                  <td data-column="sla" className="px-3 py-3 text-center">
                    <SlaBadge
                      state={sla.state}
                      label={sla.label}
                      className="h-7 min-w-24 justify-center rounded-lg px-2.5 text-xs font-semibold"
                    />
                  </td>
                ) : null}
                {show("assignee") ? (
                  <td data-column="assignee" className="hidden px-3 py-3 text-slate-600 xl:table-cell">
                    {ticket.assignee_name ?? (
                      <span className="text-slate-400">Não atribuído</span>
                    )}
                  </td>
                ) : null}
                {show("requester") ? (
                  <td data-column="requester" className="hidden px-3 py-3 text-slate-600 2xl:table-cell">
                    {ticket.requester_name}
                  </td>
                ) : null}
                {show("channel") ? (
                  <td
                    data-column="channel"
                    className="hidden whitespace-nowrap px-3 py-3 text-slate-600 lg:table-cell"
                  >
                    {optionName("canal", ticket.channel)}
                  </td>
                ) : null}
                {show("sector") ? (
                  <td data-column="sector" className="hidden px-3 py-3 text-slate-600 lg:table-cell">
                    {ticket.sector_name ?? "—"}
                  </td>
                ) : null}
                {show("team") ? (
                  <td data-column="team" className="hidden px-3 py-3 text-slate-600 md:table-cell">
                    {ticket.team_name ?? "Sem fila"}
                  </td>
                ) : null}
                {show("updated") ? (
                  <td data-column="updated" className="px-5 py-3 text-right text-xs text-slate-500">
                    {formatRelative(ticket.updated_at)}
                  </td>
                ) : null}
                {showActions ? (
                  <td data-column="acoes" className="px-5 py-3">
                    {canManage(ticket) ? (
                      <div className="flex flex-row flex-nowrap items-center gap-1.5">
                        <Link
                          href={`/chamados/${ticket.id}?editar=1`}
                          title="Editar chamado"
                          aria-label="Editar chamado"
                          className="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <Icon name="editar" className="h-4 w-4" />
                        </Link>
                        <ConfirmAction
                          action={deleteTicketAction}
                          fields={{ ticket_id: ticket.id }}
                          title="Excluir chamado"
                          description={ticket.subject}
                          warning="O chamado sai das listas e vai para a Lixeira, onde pode ser restaurado. Mensagens, anexos e histórico são preservados."
                          iconOnly
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                        />
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
