import Link from "next/link";
import { purgeTicketDraftAction, restoreTicketDraftAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { countDeletedTickets, listChannels } from "@/lib/queries";
import { listDeletedTicketDrafts } from "@/lib/ticket-drafts";
import { PriorityBadge } from "@/components/priority-badge";
import { ConfirmAction } from "@/components/confirm-action";
import { Card, EmptyState, ListHeader, PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { LixeiraTabs } from "@/components/lixeira-tabs";
import { Icon } from "@/components/icons";
import { formatDateTime } from "@/lib/types";

const PATH = "/chamados/excluidos/rascunhos";

const OK_MESSAGES: Record<string, string> = {
  restaurado: "Rascunho restaurado. Ele voltou para a lista de rascunhos do autor.",
  excluido: "Rascunho apagado em definitivo, com os anexos enviados.",
};

/**
 * Rascunhos excluídos: o rascunho sai da lista de rascunhos do usuário e fica aqui
 * até ser restaurado ou apagado de vez. O administrador enxerga a lixeira de todos.
 */
export default async function DeletedTicketDraftsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : null;
  const isAdmin = user.role === "admin";

  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const canal = typeof params.canal === "string" ? params.canal : "";

  const allDrafts = listDeletedTicketDrafts(isAdmin ? undefined : user.id);
  const deletedCount = countDeletedTickets(user);
  const channelNames = new Map(listChannels().map((channel) => [channel.slug, channel.name]));
  const drafts = allDrafts.filter(
    (draft) =>
      (!canal || draft.payload.channel === canal) &&
      (!q ||
        [
          draft.payload.subject,
          draft.payload.requesterName,
          draft.payload.description,
          draft.payload.teamName,
          channelNames.get(draft.payload.channel),
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q))),
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Lixeira"
        subtitle={`${allDrafts.length} ${
          allDrafts.length === 1 ? "rascunho excluído" : "rascunhos excluídos"
        } · restaure para a lista de rascunhos ou apague de vez.`}
      />

      {ok && OK_MESSAGES[ok] ? (
        <div className="alert-inline alert-inline-success">{OK_MESSAGES[ok]}</div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por assunto, solicitante, descrição, fila ou canal…"
        activeCount={canal ? 1 : 0}
        clearHref={PATH}
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "chamado", label: "Chamado" },
              { key: "prioridade", label: "Prioridade" },
              ...(isAdmin ? [{ key: "usuario", label: "Usuário" }] : []),
              { key: "fila", label: "Fila" },
              { key: "canal", label: "Canal" },
              { key: "excluido", label: "Excluído em" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Canal" htmlFor="canal">
          <select id="canal" name="canal" defaultValue={canal} className={inputClass}>
            <option value="">Todos</option>
            {[...channelNames.entries()].map(([slug, name]) => (
              <option key={slug} value={slug}>
                {name}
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
            count: deletedCount,
            active: false,
          },
          {
            href: PATH,
            label: "Rascunhos Excluídos",
            count: allDrafts.length,
            active: true,
          },
        ]}
      />

      {drafts.length ? (
        <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ListHeader
            title="Rascunhos excluídos"
            hint="Ficam no banco com os anexos até a restauração ou a exclusão definitiva."
            count={`${drafts.length} de ${allDrafts.length}`}
          />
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
                  <th data-column="chamado" className="px-5 py-3">Chamado</th>
                  <th data-column="prioridade" className="px-3 py-3">Prioridade</th>
                  {isAdmin ? (
                    <th data-column="usuario" className="px-3 py-3">Usuário</th>
                  ) : null}
                  <th data-column="fila" className="px-3 py-3">Fila</th>
                  <th data-column="canal" className="px-3 py-3">Canal</th>
                  <th data-column="excluido" className="px-3 py-3">Excluído em</th>
                  <th data-column="acoes" className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drafts.map((draft) => {
                  const payload = draft.payload;
                  return (
                    <tr key={draft.id} className="align-middle hover:bg-slate-50">
                      <td
                        data-column="numero"
                        data-row-number
                        className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                      />
                      <td data-column="chamado" className="max-w-[26rem] px-5 py-3">
                        <p className="truncate font-medium text-slate-800" title={payload.subject}>
                          {payload.subject}
                        </p>
                        <p className="truncate text-xs text-slate-500">{payload.requesterName}</p>
                      </td>
                      <td data-column="prioridade" className="px-3 py-3">
                        <PriorityBadge priority={payload.priority} />
                      </td>
                      {isAdmin ? (
                        <td data-column="usuario" className="px-3 py-3 text-slate-600">
                          {draft.createdBy === user.id ? user.name : `Usuário #${draft.createdBy}`}
                        </td>
                      ) : null}
                      <td data-column="fila" className="px-3 py-3 text-slate-600">
                        {payload.teamName}
                      </td>
                      <td data-column="canal" className="px-3 py-3 text-slate-600">
                        {channelNames.get(payload.channel) ?? payload.channel}
                      </td>
                      <td data-column="excluido" className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">
                        {draft.deletedAt ? formatDateTime(draft.deletedAt) : "—"}
                      </td>
                      <td data-column="acoes" className="px-5 py-3">
                        <div className="flex flex-row flex-nowrap items-center justify-end gap-1.5">
                          <form action={restoreTicketDraftAction}>
                            <input type="hidden" name="draft_id" value={draft.id} />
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
                            action={purgeTicketDraftAction}
                            fields={{ draft_id: draft.id }}
                            title="Excluir rascunho em definitivo"
                            description={payload.subject}
                            label="Excluir definitivamente"
                            confirmLabel="Excluir em definitivo"
                            iconOnly
                            triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                            warning="O rascunho e os anexos enviados são apagados do banco. Esta ação não pode ser desfeita."
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : allDrafts.length ? (
        <Card>
          <EmptyState
            title="Nenhum rascunho para esta busca"
            description="Ajuste a busca ou o filtro para ver os outros rascunhos excluídos."
          />
        </Card>
      ) : (
        <Card>
          <EmptyState
            title="Nenhum rascunho excluído"
            description={
              isAdmin
                ? "Quando um usuário excluir um rascunho, ele aparece aqui, com os anexos preservados, até a exclusão definitiva."
                : "Os rascunhos que você excluir aparecem aqui e podem ser restaurados para a sua lista."
            }
          />
        </Card>
      )}

      <p className="mt-3 text-xs text-slate-500">
        Voltar para a lista:{" "}
        <Link href="/chamados/rascunhos" className="font-medium text-indigo-600 hover:text-indigo-500">
          Rascunhos
        </Link>
      </p>
    </div>
  );
}
