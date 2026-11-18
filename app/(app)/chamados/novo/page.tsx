import { redirect } from "next/navigation";
import { confirmTicketAction, discardTicketDraftAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { listChannels } from "@/lib/queries";
import { getTicketDraft } from "@/lib/ticket-drafts";
import { attachmentKind, formatFileSize } from "@/lib/types";
import { BackLink } from "@/components/back-link";
import { TicketCreateForm } from "@/components/ticket-create-form";
import { PriorityBadge } from "@/components/priority-badge";
import { Card, PageHeader, buttonPrimary, buttonSecondary } from "@/components/ui";
import { Icon } from "@/components/icons";

export default async function NewTicketPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const error = typeof params.erro === "string" ? params.erro : null;
  const draftParam = typeof params.rascunho === "string" ? params.rascunho : null;

  // Revisão antes da abertura: o chamado só existe depois de “Enviar chamado”.
  if (draftParam) {
    const draft = getTicketDraft(Number(draftParam));
    if (!draft || draft.createdBy !== user.id) redirect("/chamados/novo");
    const payload = draft.payload;
    const channel = listChannels().find((item) => item.slug === payload.channel);
    const details: Array<[string, string]> = [
      ["Solicitante", payload.requesterName],
      ["Categoria", payload.categoryName || "Não classificada"],
      ["Fila", payload.teamName],
      ["Equipamento", payload.equipmentName || "Sem equipamento"],
      ["Setor", payload.sectorName || "Não informado"],
      ["Canal", channel?.name ?? payload.channel],
    ];

    return (
      <>
        <PageHeader
          title="Confirmar chamado"
          subtitle="Confira o relato e os anexos. O chamado só é aberto e enviado à equipe depois de clicar em Enviar chamado."
          action={
            <BackLink fallback="/chamados" className={buttonSecondary}>
              <Icon name="voltar" className="h-4 w-4" />
              Voltar
            </BackLink>
          }
        />

        {error === "config" ? (
          <div className="alert-inline alert-inline-error">
            Nenhuma prioridade ou canal disponível no momento. Contate o administrador.
          </div>
        ) : null}

        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-900">
          <Icon name="relatorio" className="mt-0.5 h-4 w-4 shrink-0" />
          Rascunho salvo. Nada foi enviado à equipe ainda.
        </div>

        <Card className="p-6">
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={payload.priority} />
            <span className="text-xs text-slate-500">
              {payload.teamName} · {channel?.name ?? payload.channel}
            </span>
          </div>
          <h2 className="mt-3 text-xl font-semibold tracking-tight text-slate-900">
            {payload.subject}
          </h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
            {payload.description}
          </p>

          <dl className="mt-5 grid gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {label}
                </dt>
                <dd className="mt-0.5 text-slate-700">{value}</dd>
              </div>
            ))}
          </dl>

          {draft.attachments.length ? (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Anexos ({draft.attachments.length})
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {draft.attachments.map((attachment) => {
                  const href = `/uploads/${attachment.storedName}`;
                  const kind = attachmentKind(attachment.mimeType);
                  return (
                    <div
                      key={attachment.storedName}
                      className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                    >
                      {kind === "image" ? (
                        <img
                          src={href}
                          alt={attachment.fileName}
                          className="h-36 w-full bg-slate-100 object-cover"
                        />
                      ) : kind === "video" ? (
                        <video
                          src={href}
                          controls
                          className="h-36 w-full bg-slate-900 object-contain"
                        />
                      ) : (
                        <div className="grid h-20 place-items-center bg-slate-100 text-slate-400">
                          <Icon name="relatorio" className="h-7 w-7" />
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="truncate text-xs font-medium text-slate-700">
                          {attachment.fileName}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatFileSize(attachment.size)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <form action={discardTicketDraftAction}>
              <input type="hidden" name="draft_id" value={draft.id} />
              <button type="submit" className={buttonSecondary}>
                Descartar rascunho
              </button>
            </form>
            <form action={confirmTicketAction}>
              <input type="hidden" name="draft_id" value={draft.id} />
              <button type="submit" className={buttonPrimary}>
                <Icon name="seta" className="h-4 w-4" />
                Enviar chamado
              </button>
            </form>
          </div>
        </Card>
      </>
    );
  }

  const errorMessage =
    error === "config"
      ? "Nenhuma prioridade ou canal disponível no momento. Contate o administrador."
      : error === "campos"
        ? "Preencha os campos obrigatórios do formulário."
        : "Descreva o chamado com pelo menos 10 caracteres.";

  return (
    <>
      <PageHeader
        title="Novo chamado"
        subtitle="Escreva o relato do problema: o sistema gera o título e enquadra o chamado automaticamente."
        action={
          <BackLink fallback="/chamados" className={buttonSecondary}>
            <Icon name="voltar" className="h-4 w-4" />
            Voltar
          </BackLink>
        }
      />

      {error ? (
        <div className="alert-inline alert-inline-error">
          {errorMessage}
        </div>
      ) : null}

      <Card className="p-6">
        <TicketCreateForm user={user} />
      </Card>
    </>
  );
}
