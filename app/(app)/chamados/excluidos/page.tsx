import Link from "next/link";
import { purgeTicketAction, restoreTicketAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { listTickets } from "@/lib/queries";
import { countDeletedTicketDrafts } from "@/lib/ticket-drafts";
import { branchScope } from "@/lib/branch-scope";
import { Card, EmptyState, ListHeader, PageHeader, StatusBadge, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { LixeiraTabs } from "@/components/lixeira-tabs";
import { ConfirmAction } from "@/components/confirm-action";
import { Icon } from "@/components/icons";
import { STATUS_LABELS, formatDateTime, ticketCode } from "@/lib/types";

const OK_MESSAGES: Record<string, string> = {
  restaurado: "Chamado restaurado. Ele voltou a ficar ativo para o solicitante e para a equipe.",
  excluido: "Chamado excluído em definitivo, com mensagens, anexos e histórico.",
  movido: "Chamado movido para Excluídos. Ele pode ser restaurado aqui ou apagado de vez.",
};

/**
 * Chamados excluídos: cada usuário (solicitante, técnico ou administrador) tem a
 * própria caixa, com mensagens, anexos e histórico preservados. Só o administrador
 * enxerga a caixa de todos e pode restaurar o chamado ou apagá-lo de vez.
 */
export default async function DeletedTicketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : null;
  const erro = typeof params.erro === "string" ? params.erro : null;
  const isAdmin = user.role === "admin";

  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const statusFilter = typeof params.status === "string" ? params.status : "";

  // Cada usuário tem a própria caixa de excluídos; só o administrador vê a de todos.
  const allTickets = listTickets({
    deletedOnly: true,
    deletedBy: isAdmin ? undefined : user.id,
    // Técnico: só os chamados das filiais pelas quais responde.
    branchIds: branchScope(user) ?? undefined,
    order: "desc",
    limit: 300,
  });
  const draftsCount = countDeletedTicketDrafts(user.id);
  const tickets = allTickets.filter(
    (ticket) =>
      (!statusFilter || ticket.status === statusFilter) &&
      (!q ||
        [
          ticketCode(ticket.id),
          ticket.subject,
          ticket.requester_name,
          ticket.branch_name,
          ticket.deleted_by_name,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q))),
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Lixeira"
        subtitle={
          isAdmin
            ? `${allTickets.length} ${
                allTickets.length === 1 ? "chamado excluído" : "chamados excluídos"
              } · ${draftsCount} ${
                draftsCount === 1 ? "rascunho" : "rascunhos"
              } na lixeira · o registro permanece no banco.`
            : `${allTickets.length} ${
                allTickets.length === 1
                  ? "chamado excluído por você"
                  : "chamados excluídos por você"
              } · ${draftsCount} ${draftsCount === 1 ? "rascunho excluído" : "rascunhos excluídos"} na lixeira.`
        }
      />

      {ok && OK_MESSAGES[ok] ? (
        <div className="alert-inline alert-inline-success">{OK_MESSAGES[ok]}</div>
      ) : null}

      {erro === "nao-encontrado" ? (
        <div className="alert-inline alert-inline-error">
          Este chamado não está mais na caixa de excluídos. Atualize a página e tente novamente.
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por assunto, solicitante, filial ou número…"
        activeCount={statusFilter ? 1 : 0}
        clearHref="/chamados/excluidos"
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "chamado", label: "Chamado" },
              { key: "solicitante", label: "Solicitante" },
              { key: "filial", label: "Filial" },
              { key: "status", label: "Status" },
              ...(isAdmin ? [{ key: "usuario", label: "Usuário" }] : []),
              { key: "excluido", label: "Excluído em" },
              ...(isAdmin ? [{ key: "acoes", label: "Ações" }] : []),
            ]}
          />
        }
      >
        <FilterField label="Status" htmlFor="status">
          <select id="status" name="status" defaultValue={statusFilter} className={inputClass}>
            <option value="">Todos</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      <LixeiraTabs
        tabs={[
          {
            href: "/chamados/excluidos",
            label: "Chamados excluídos",
            count: allTickets.length,
            active: true,
          },
          {
            href: "/chamados/excluidos/rascunhos",
            label: "Rascunhos Excluídos",
            count: draftsCount,
            active: false,
          },
        ]}
      />


      {tickets.length ? (
        <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ListHeader
            title="Chamados excluídos"
            hint="Ficam no banco com mensagens, anexos e histórico até a exclusão definitiva."
            count={`${tickets.length} de ${allTickets.length}`}
          />
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="chamado" className="px-5 py-3">Chamado</th>
                  <th data-column="solicitante" className="px-3 py-3">Solicitante</th>
                  <th data-column="filial" className="hidden px-3 py-3 lg:table-cell">Filial</th>
                  <th data-column="status" className="px-3 py-3">Status</th>
                  {isAdmin ? (
                    <th data-column="usuario" className="px-3 py-3">Usuário</th>
                  ) : null}
                  <th data-column="excluido" className="px-5 py-3">Excluído em</th>
                  {isAdmin ? (
                    <th data-column="acoes" className="px-5 py-3 text-right">
                      Ações
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((ticket) => (
                  <tr key={ticket.id} className="align-middle hover:bg-slate-50">
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="chamado" className="max-w-[26rem] px-5 py-3">
                      <Link href={`/chamados/${ticket.id}`} className="block min-w-0">
                        <span className="font-mono text-xs text-slate-400">
                          {ticketCode(ticket.id)}
                        </span>
                        <span
                          className="block truncate font-medium text-slate-800 hover:text-indigo-700"
                          title={ticket.subject}
                        >
                          {ticket.subject}
                        </span>
                      </Link>
                    </td>
                    <td data-column="solicitante" className="px-3 py-3 text-slate-600">
                      {ticket.requester_name}
                    </td>
                    <td
                      data-column="filial"
                      className="hidden px-3 py-3 text-slate-600 lg:table-cell"
                    >
                      {ticket.branch_name ?? "Não informada"}
                    </td>
                    <td data-column="status" className="px-3 py-3">
                      <StatusBadge status={ticket.status} />
                    </td>
                    {isAdmin ? (
                      <td data-column="usuario" className="px-3 py-3 text-slate-600">
                        {ticket.deleted_by_name ?? ticket.requester_name}
                      </td>
                    ) : null}
                    <td
                      data-column="excluido"
                      className="whitespace-nowrap px-5 py-3 text-xs text-slate-500"
                    >
                      {ticket.deleted_at ? formatDateTime(ticket.deleted_at) : "—"}
                    </td>
                    {isAdmin ? (
                      <td data-column="acoes" className="whitespace-nowrap px-5 py-3">
                        <div className="flex flex-row flex-nowrap items-center justify-end gap-1.5">
                          <form action={restoreTicketAction}>
                            <input type="hidden" name="ticket_id" value={ticket.id} />
                            <button
                              type="submit"
                              title="Restaurar"
                              aria-label="Restaurar"
                              className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100"
                            >
                              <Icon name="voltar" className="h-4 w-4" />
                            </button>
                          </form>
                          <ConfirmAction
                            action={purgeTicketAction}
                            fields={{ ticket_id: ticket.id }}
                            title="Excluir chamado em definitivo"
                            description={`${ticketCode(ticket.id)} · ${ticket.subject}`}
                            label="Excluir definitivamente"
                            confirmLabel="Excluir em definitivo"
                            iconOnly
                            triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                            warning="O chamado, as mensagens, os anexos (inclusive os arquivos), o histórico e as marcações de leitura são apagados do banco. Esta ação não pode ser desfeita."
                          />
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : allTickets.length ? (
        <Card>
          <EmptyState
            title="Nenhum chamado para esta busca"
            description="Ajuste a busca ou os filtros para ver os outros chamados excluídos."
          />
        </Card>
      ) : (
        <Card>
          <EmptyState
            title="Nenhum chamado excluído"
            description={
              isAdmin
                ? "Quando o solicitante ou a equipe excluir um chamado, o registro aparece aqui, fechado, com quem o excluiu e com o histórico preservado."
                : "Chamados que você excluir aparecem aqui, fechados e com o histórico preservado. O administrador enxerga a caixa de todos."
            }
          />
        </Card>
      )}
    </div>
  );
}
