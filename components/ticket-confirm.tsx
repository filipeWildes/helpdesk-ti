import Link from "next/link";
import { confirmTicketAction } from "@/lib/actions";
import { listActiveRequesters, listChannels } from "@/lib/queries";
import { aiProviderLabel } from "@/lib/settings";
import { triagePriorityLabel } from "@/lib/triage";
import { attachmentKind, formatFileSize, uploadPublicPath } from "@/lib/types";
import type { TicketDraft } from "@/lib/ticket-drafts";
import { PriorityBadge } from "./priority-badge";
import { RequesterQuickPick } from "./requester-quick-pick";
import { ModalCancel } from "./modal-form";
import { Icon } from "./icons";
import { buttonPrimary, buttonSecondary } from "./ui";

/**
 * Revisão do rascunho antes da abertura. Nada é enviado à equipe até o clique
 * em “Enviar chamado”; cancelar apenas volta ao formulário preenchido.
 */
export function TicketConfirm({
  draft,
  returnTo,
  returnPath,
  editBasePath = "/chamados",
  canPickRequester = false,
}: {
  draft: TicketDraft;
  /** Origem do fluxo (ex.: rascunhos), para voltar à mesma tela ao concluir. */
  returnTo?: string;
  /** Página onde o modal foi aberto: o fluxo volta para ela ao concluir. */
  returnPath?: string;
  /** Tela que reabre o formulário de edição (a mesma em que o modal abriu). */
  editBasePath?: string;
  /** Equipe escolhe o solicitante direto na confirmação, sem abrir a edição. */
  canPickRequester?: boolean;
}) {
  const payload = draft.payload;
  // Rascunho já salvo na lista: em vez de salvar de novo, a revisão oferece a
  // volta ao formulário para editar o chamado antes de enviar.
  const editQuery = new URLSearchParams({ editar: String(draft.id) });
  if (returnTo) editQuery.set("voltar", returnTo);
  if (returnPath) editQuery.set("retorno", returnPath);
  const editHref = `${editBasePath}?${editQuery.toString()}`;
  const channel = listChannels().find((item) => item.slug === payload.channel);
  // Caixa de seleção de solicitante: a pessoa escolhida vira o solicitante do
  // chamado na hora, sem passar pela edição do formulário.
  const requesterOptions: Array<{
    id: number;
    name: string;
    login?: string | null;
    detail: string | null;
  }> = canPickRequester
    ? listActiveRequesters().map((requester) => ({
        id: requester.id,
        name: requester.name,
        login: requester.login,
        detail: requester.sector_name ?? null,
      }))
    : [];
  if (
    canPickRequester &&
    !requesterOptions.some((option) => option.id === payload.requesterId)
  ) {
    requesterOptions.unshift({
      id: payload.requesterId,
      name: payload.requesterName,
      login: null,
      detail: null,
    });
  }
  // Quadro da análise: sempre visível na confirmação, com a I.A. que respondeu.
  const analysis = payload.analysis;
  const analysisEngine = analysis
    ? analysis.source === "ia"
      ? `IA (${aiProviderLabel(analysis.provider ?? "")})`
      : "Regras locais de palavras-chave"
    : "Classificação registrada na abertura";
  const analysisRows: Array<[string, string]> = analysis
    ? [
        ["Categoria", analysis.categoryName || "Não classificada"],
        ["Criticidade", triagePriorityLabel(analysis.criticality)],
        ["Prioridade", analysis.priorityName || "—"],
        ["Fila", analysis.teamName || "Sem fila"],
        ["Equipamento", analysis.equipmentName || "Não identificado"],
        ["Filial", analysis.branchName || "A do solicitante"],
        ["Confiança", `${Math.round(analysis.confidence * 100)}%`],
      ]
    : [
        ["Categoria", payload.categoryName || "Não classificada"],
        ["Fila", payload.teamName || "Sem fila"],
        ["Equipamento", payload.equipmentName || "Sem equipamento"],
        ["Filial", payload.branchName || "Não informada"],
      ];

  // Com o seletor aberto, a linha “Solicitante” do resumo sai de cena: a própria
  // caixa de busca mostra quem foi escolhido para a abertura.
  const details: Array<[string, string]> = [
    ...(canPickRequester ? [] : [["Solicitante", payload.requesterName] as [string, string]]),
    ["Categoria", payload.categoryName || "Não classificada"],
    ["Fila", payload.teamName],
    ["Equipamento", payload.equipmentName || "Sem equipamento"],
    ["Setor", payload.sectorName || "Não informado"],
    ["Filial", payload.branchName || "Não informada"],
    ["Canal", channel?.name ?? payload.channel],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <PriorityBadge priority={payload.priority} />
        <span className="text-xs text-slate-500">
          {payload.teamName} · {channel?.name ?? payload.channel}
        </span>
      </div>
      <h2 className="text-xl font-semibold tracking-tight text-slate-900">{payload.subject}</h2>
      {payload.aiRevised ? (
        <p className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">
          <Icon name="check" className="h-3.5 w-3.5" />
          Texto revisado pela IA. Leia a descrição abaixo antes de enviar.
        </p>
      ) : null}
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
        {payload.description}
      </p>

      {canPickRequester ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
          <RequesterQuickPick
            options={requesterOptions}
            defaultValue={payload.requesterId}
            formId="confirm-ticket"
          />
        </div>
      ) : null}

      <dl className="grid gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
            <dd className="mt-0.5 text-slate-700">{value}</dd>
          </div>
        ))}
      </dl>

      {draft.attachments.length ? (
        <div className="border-t border-slate-200 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Anexos ({draft.attachments.length})
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {draft.attachments.map((attachment) => {
              const href = uploadPublicPath(attachment.storedName);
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
                      className="h-32 w-full bg-slate-100 object-cover"
                    />
                  ) : kind === "video" ? (
                    <video src={href} controls className="h-32 w-full bg-slate-900 object-contain" />
                  ) : (
                    <div className="grid h-16 place-items-center bg-slate-100 text-slate-400">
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

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-700">
        <p className="text-sm font-semibold text-slate-900">
          Análise da I.A.{" "}
          <span className="font-normal text-slate-500">· {analysisEngine}</span>
        </p>
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {analysisRows.map(([label, value]) => (
            <div key={label} className="flex gap-1">
              <dt className="text-slate-500">{label}:</dt>
              <dd className="font-medium text-slate-800">{value}</dd>
            </div>
          ))}
        </dl>
        {analysis?.reasons.length ? (
          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-slate-600">
            {analysis.reasons.slice(0, 3).map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <ModalCancel />
          <Link href={editHref} className={buttonSecondary}>
            <Icon name="editar" className="h-4 w-4" />
            Editar chamado
          </Link>
        </div>
        <form id="confirm-ticket" action={confirmTicketAction}>
          <input type="hidden" name="draft_id" value={draft.id} />
          {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
          {returnPath ? <input type="hidden" name="return_path" value={returnPath} /> : null}
          <button type="submit" className={buttonPrimary}>
            <Icon name="seta" className="h-4 w-4" />
            Enviar chamado
          </button>
        </form>
      </div>
    </div>
  );
}
