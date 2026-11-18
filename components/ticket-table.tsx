import Link from "next/link";
import { ticketSlaSummary } from "@/lib/sla";
import { formatDateTime, formatRelative, ticketCode, type TicketListItem } from "@/lib/types";
import { PriorityBadge } from "./priority-badge";
import { SlaBadge, StatusBadge } from "./ui";
import { EntityPhoto } from "./images";

/**
 * Tabela de chamados com colunas configuráveis. A coluna "Chamado" é fixa; as demais
 * vêm das preferências do usuário (SLA só existe para administradores).
 */
export function TicketTable({
  tickets,
  columns,
  fill = false,
}: {
  tickets: TicketListItem[];
  columns: string[];
  fill?: boolean;
}) {
  const show = (key: string) => columns.includes(key);

  return (
    <div className={`table-scroll overflow-x-auto ${fill ? "table-fill" : ""}`}>
      <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead>
          <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <th className="px-5 py-3">Chamado</th>
            <th className="whitespace-nowrap px-3 py-3">Data/hora</th>
            {show("status") ? <th data-column="status" className="px-3 py-3">Status</th> : null}
            {show("priority") ? <th data-column="priority" className="px-3 py-3">Prioridade</th> : null}
            {show("sla") ? <th data-column="sla" className="px-3 py-3">SLA</th> : null}
            {show("assignee") ? (
              <th data-column="assignee" className="hidden px-3 py-3 xl:table-cell">Responsável</th>
            ) : null}
            {show("requester") ? (
              <th data-column="requester" className="hidden px-3 py-3 2xl:table-cell">Solicitante</th>
            ) : null}
            {show("sector") ? (
              <th data-column="sector" className="hidden px-3 py-3 lg:table-cell">Setor</th>
            ) : null}
            {show("team") ? <th data-column="team" className="hidden px-3 py-3 md:table-cell">Fila</th> : null}
            {show("updated") ? (
              <th data-column="updated" className="px-5 py-3 text-right">Atualizado</th>
            ) : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tickets.map((ticket) => {
            const sla = show("sla") ? ticketSlaSummary(ticket) : null;
            return (
              <tr
                key={ticket.id}
                className={`group transition hover:bg-slate-50 ${
                  ticket.viewed === false ? "bg-indigo-50/40" : ""
                }`}
              >
                <td className="max-w-[26rem] px-5 py-3">
                  <div className="flex items-start gap-3">
                    <EntityPhoto
                      path={ticket.attachment_path}
                      alt={ticket.attachment_name ?? ticket.subject}
                      size="md"
                    />
                    <Link href={`/chamados/${ticket.id}`} className="block min-w-0">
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
                  <td data-column="status" className="px-3 py-3">
                    <StatusBadge status={ticket.status} />
                  </td>
                ) : null}
                {show("priority") ? (
                  <td data-column="priority" className="px-3 py-3">
                    <PriorityBadge priority={ticket.priority} />
                  </td>
                ) : null}
                {sla ? (
                  <td data-column="sla" className="px-3 py-3">
                    <SlaBadge state={sla.state} label={sla.label} />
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
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
