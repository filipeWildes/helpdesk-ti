import Link from "next/link";
import { deleteTicketDraftAction } from "@/lib/actions";
import { listPriorities } from "@/lib/queries";
import { getTicketDraft, listTicketDrafts } from "@/lib/ticket-drafts";
import { ConfirmAction } from "@/components/confirm-action";
import { PriorityBadge } from "@/components/priority-badge";
import { TicketDraftModals } from "@/components/ticket-draft-modals";
import { Card, EmptyState, ListHeader, PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { Icon } from "@/components/icons";
import { formatDateTime, type UserRow } from "@/lib/types";

/**
 * Caixa de rascunhos de um canal (Teams ou WhatsApp): os chamados iniciados
 * pelas entradas do módulo e fechados sem enviar. A lista mostra só os
 * rascunhos do próprio usuário com o canal escolhido; a revisão e a edição
 * abrem em modal sobre esta tela, e o envio volta para ela.
 */
export function ChannelDrafts({
  user,
  basePath,
  channelSlug,
  title,
  subtitle,
  emptyTitle,
  emptyDescription,
  params,
}: {
  user: UserRow;
  basePath: string;
  /** Canal dos chamados que entram nesta caixa. */
  channelSlug: string;
  title: string;
  subtitle: string;
  emptyTitle: string;
  emptyDescription: string;
  params: Record<string, string | string[] | undefined>;
}) {
  const pick = (key: string) =>
    typeof params[key] === "string" ? (params[key] as string) : "";
  const q = pick("q").trim().toLowerCase();
  const prioridade = pick("prioridade");
  const canGenerate = user.role !== "solicitante";

  const allDrafts = listTicketDrafts(user.id).filter(
    (draft) => draft.payload.channel.toLowerCase() === channelSlug.toLowerCase(),
  );
  const priorities = listPriorities();
  const drafts = allDrafts.filter(
    (draft) =>
      (!prioridade || draft.payload.priority === prioridade) &&
      (!q ||
        [
          draft.payload.subject,
          draft.payload.requesterName,
          draft.payload.description,
          draft.payload.teamName,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q))),
  );
  const reviewDraft = pick("rascunho") ? getTicketDraft(Number(pick("rascunho"))) : undefined;
  const editDraft = pick("editar") ? getTicketDraft(Number(pick("editar"))) : undefined;

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title={title}
        subtitle={`${allDrafts.length} ${
          allDrafts.length === 1 ? "rascunho salvo" : "rascunhos salvos"
        } · ${subtitle}`}
      />

      {pick("ok") === "movido" ? (
        <div className="alert-inline alert-inline-success">
          Rascunho movido para a lixeira. Ele fica em Chamados → Lixeira, na aba Rascunhos
          Excluídos.
        </div>
      ) : null}

      <TicketDraftModals
        user={user}
        reviewDraft={reviewDraft?.createdBy === user.id ? reviewDraft : undefined}
        editDraft={editDraft?.createdBy === user.id ? editDraft : undefined}
        basePath={basePath}
        closeHref={basePath}
        returnPath={basePath}
      />

      <ListToolbar
        q={pick("q")}
        placeholder="Buscar por assunto, solicitante ou descrição…"
        activeCount={prioridade ? 1 : 0}
        clearHref={basePath}
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "chamado", label: "Chamado" },
              { key: "prioridade", label: "Prioridade" },
              { key: "solicitante", label: "Solicitante" },
              { key: "descricao", label: "Descrição" },
              { key: "fila", label: "Fila" },
              { key: "salvo", label: "Salvo em" },
              { key: "anexos", label: "Anexos" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Prioridade" htmlFor="prioridade">
          <select id="prioridade" name="prioridade" defaultValue={prioridade} className={inputClass}>
            <option value="">Todas</option>
            {priorities.map((option) => (
              <option key={option.id} value={option.slug}>
                {option.name}
              </option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      {drafts.length ? (
        <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ListHeader
            title="Rascunhos salvos"
            hint="Chamados preparados a partir das entradas deste canal e ainda não enviados à equipe."
            count={`${drafts.length} de ${allDrafts.length}`}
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
                  <th data-column="prioridade" className="px-3 py-3">Prioridade</th>
                  <th data-column="solicitante" className="px-3 py-3">Solicitante</th>
                  <th data-column="descricao" className="px-3 py-3">Descrição</th>
                  <th data-column="fila" className="px-3 py-3">Fila</th>
                  <th data-column="salvo" className="px-3 py-3">Salvo em</th>
                  <th data-column="anexos" className="px-3 py-3">Anexos</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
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
                      </td>
                      <td data-column="prioridade" className="px-3 py-3">
                        <PriorityBadge priority={payload.priority} />
                      </td>
                      <td data-column="solicitante" className="px-3 py-3 text-slate-600">
                        {payload.requesterName}
                      </td>
                      <td data-column="descricao" className="max-w-[22rem] px-3 py-3 text-xs text-slate-500">
                        <span className="block truncate" title={payload.description}>
                          {payload.description}
                        </span>
                      </td>
                      <td data-column="fila" className="px-3 py-3 text-slate-600">
                        {payload.teamName}
                      </td>
                      <td data-column="salvo" className="px-3 py-3 text-xs text-slate-500">
                        {formatDateTime(draft.createdAt)}
                      </td>
                      <td data-column="anexos" className="px-3 py-3 text-center">
                        <span className="inline-flex h-8 min-w-20 items-center justify-center whitespace-nowrap rounded-lg bg-slate-50 px-3 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                          {draft.attachments.length}
                        </span>
                      </td>
                      <td data-column="acoes" className="px-5 py-3">
                        <div className="flex flex-row flex-nowrap items-center gap-1.5">
                          <Link
                            href={`${basePath}?rascunho=${draft.id}`}
                            title="Revisar, editar e enviar"
                            aria-label="Revisar, editar e enviar"
                            className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100"
                          >
                            <Icon name="check" className="h-4 w-4" />
                          </Link>
                          {canGenerate ? (
                            <ConfirmAction
                              action={deleteTicketDraftAction}
                              fields={{ draft_id: draft.id, return_path: basePath }}
                              label="Excluir"
                              title="Excluir rascunho"
                              description="O rascunho sai desta lista e vai para a lixeira."
                              warning="Ele fica na aba Rascunhos Excluídos, de onde pode ser restaurado ou apagado de vez."
                              iconOnly
                              triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                            />
                          ) : null}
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
            description="Ajuste a busca ou os filtros para ver os outros rascunhos salvos."
          />
        </Card>
      ) : (
        <Card>
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </Card>
      )}
    </div>
  );
}
