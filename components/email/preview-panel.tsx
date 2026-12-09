import Link from "next/link";
import {
  deleteEmailMessageAction,
  regenerateEmailAction,
  saveEmailDraftAction,
  sendEmailAction,
  updateEmailDraftAction,
} from "@/lib/actions";
import {
  EMAIL_NEED_OPTIONS,
  emailNeedLabel,
  emailPreviewHtml,
  type EmailMessageDetail,
} from "@/lib/email";
import { ConfirmAction } from "@/components/confirm-action";
import { Icon } from "@/components/icons";
import { EntityPhoto } from "@/components/images";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { buttonPrimary, buttonSecondary, inputClass, labelClass } from "@/components/ui";
import { formatDateTime, supplyUnitLabel, uploadPublicPath } from "@/lib/types";
import { EmailBodyEditor } from "./rich-editor";
import { PendingSubmit } from "./pending-submit";

const STATUS_STYLES: Record<string, string> = {
  rascunho: "bg-amber-50 text-amber-700 ring-amber-200",
  enviado: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  excluido: "bg-slate-100 text-slate-600 ring-slate-200",
};

const STATUS_LABELS: Record<string, string> = {
  rascunho: "Rascunho",
  enviado: "Enviado",
  excluido: "Excluído",
};

const AI_PENDING = {
  title: "A IA está redigindo o e-mail…",
  description:
    "O modelo do tipo, os itens, o prazo, os destinatários e o conteúdo dos anexos estão sendo considerados. A prévia é atualizada em seguida.",
} as const;

const SEND_PENDING = {
  title: "Enviando o e-mail…",
  description: "A mensagem está indo para o Microsoft 365 com os destinatários, cópias e anexos.",
} as const;

function kilobytes(size: number): string {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

/**
 * Conteúdo da prévia do e-mail: resumo, corpo, anexos e itens compactos, com as
 * ações de editar, gerar novamente, salvar, enviar e excluir. É usado na janela
 * modal das caixas e, como alternativa, na página inteira da prévia.
 */
export function EmailPreviewPanel({
  message,
  senderFallback,
  origin = "page",
  hideSaveDraft = false,
}: {
  message: EmailMessageDetail;
  senderFallback: string;
  /** `modal` faz as ações voltarem para a lista com a prévia aberta. */
  origin?: "page" | "modal";
  /** A prévia aberta dos rascunhos já está salva: não oferece “Salvar rascunho”. */
  hideSaveDraft?: boolean;
}) {
  const isSent = message.status === "enviado";
  const to = message.recipients.filter((recipient) => recipient.kind !== "cc");
  const cc = message.recipients.filter((recipient) => recipient.kind === "cc");
  const neededBy = message.needed_by || "disponibilidade";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
            STATUS_STYLES[message.status] ?? STATUS_STYLES.rascunho
          }`}
        >
          {STATUS_LABELS[message.status] ?? message.status}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200">
          <Icon name="admin" className="h-3 w-3" />
          {message.ai_source === "ia" ? "Corpo gerado por IA" : "Corpo gerado pelo modelo"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
          <Icon name="relogio" className="h-3 w-3" />
          {emailNeedLabel(message.needed_by, message.needed_date)}
        </span>
        <span className="text-xs text-slate-500">
          Remetente: {message.sender || senderFallback || "não configurado"}
        </span>
      </div>

      {message.error ? (
        <div className="alert-inline alert-inline-error">
          <div>
            <p className="font-semibold">Detalhe do Microsoft 365</p>
            <p className="mt-1 break-words">{message.error}</p>
          </div>
        </div>
      ) : null}

      {message.status === "excluido" ? (
        <div className="alert-inline alert-inline-info">
          Esta mensagem está na caixa de excluídos.{" "}
          <Link href="/admin/email/excluidos" className="font-semibold text-indigo-700">
            Abrir a caixa
          </Link>
          .
        </div>
      ) : null}

      <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
        <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
          <dt className="text-slate-500">Assunto</dt>
          <dd className="min-w-0 break-words text-right font-medium text-slate-800">
            {message.subject}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
          <dt className="text-slate-500">Para</dt>
          <dd className="min-w-0 break-words text-right font-medium text-slate-800">
            {to.length
              ? to
                  .map((recipient) =>
                    recipient.name ? `${recipient.name} · ${recipient.address}` : recipient.address,
                  )
                  .join(" | ")
              : "Nenhum destinatário direto"}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
          <dt className="text-slate-500">Cc</dt>
          <dd className="min-w-0 break-words text-right font-medium text-slate-800">
            {cc.length
              ? cc.map((recipient) => recipient.address).join(" | ")
              : "Nenhuma cópia"}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
          <dt className="text-slate-500">
            {message.status === "enviado" ? "Enviado em" : "Criado em"}
          </dt>
          <dd className="font-medium text-slate-800">
            {formatDateTime(
              message.status === "enviado"
                ? (message.sent_at ?? message.created_at)
                : message.created_at,
            )}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
          <dt className="text-slate-500">Criado por</dt>
          <dd className="font-medium text-slate-800">{message.created_by_name ?? "—"}</dd>
        </div>
      </dl>

      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Prévia da mensagem</h3>
          <span className="text-xs text-slate-500">
            É este o corpo enviado; a edição preserva imagens e tabelas.
          </span>
        </div>
        <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white p-4">
          <p className="mb-3 border-b border-slate-100 pb-3 text-sm font-semibold text-slate-800">
            {message.subject}
          </p>
          <div
            className="break-words text-sm leading-relaxed text-slate-700 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_img]:my-2 [&_img]:max-w-full [&_li]:mb-0.5 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3 [&_strong]:font-semibold [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-200 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: emailPreviewHtml(message.body_html) }}
          />
        </div>
      </div>

      {message.attachments.length ? (
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Anexos</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {message.attachments.map((attachment) => (
              <li key={attachment.id}>
                <a
                  href={uploadPublicPath(attachment.stored_name)}
                  download={attachment.file_name}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Icon name="anexo" className="h-3.5 w-3.5" />
                  {attachment.file_name}
                  <span className="text-[11px] text-slate-500">{kilobytes(attachment.size)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Itens da requisição</h3>
          <span className="text-xs text-slate-500">
            {message.items_count} {message.items_count === 1 ? "item" : "itens"} ·{" "}
            {message.items_quantity} unidade(s)
          </span>
        </div>
        {message.items.length ? (
          <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-slate-200">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-xs [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-12 px-2 py-2 text-center">
                    Nº
                  </th>
                  <th data-column="imagem" data-sort="none" className="px-2 py-2">
                    Imagem
                  </th>
                  <th data-column="insumo" className="px-3 py-2">
                    Insumo
                  </th>
                  <th data-column="quantidade" className="px-2 py-2 text-right">
                    Qtde
                  </th>
                  <th data-column="saldo" className="px-3 py-2 text-right">
                    Saldo
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {message.items.map((item) => (
                  <tr key={item.id} className="align-middle hover:bg-slate-50">
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-2 py-1 text-center text-[11px] text-slate-500 tabular-nums"
                    />
                    <td data-column="imagem" className="px-2 py-1">
                      <EntityPhoto
                        path={item.photo_path}
                        alt={item.supply_name}
                        size="sm"
                        toggleable={false}
                      />
                    </td>
                    <td
                      data-column="insumo"
                      className="max-w-[16rem] truncate px-3 py-1 font-medium text-slate-800"
                      title={item.supply_name}
                    >
                      {item.supply_name}
                    </td>
                    <td
                      data-column="quantidade"
                      className="whitespace-nowrap px-2 py-1 text-right text-slate-600"
                    >
                      {item.quantity} {supplyUnitLabel(item.unit).toLowerCase()}
                    </td>
                    <td
                      data-column="saldo"
                      className="whitespace-nowrap px-3 py-1 text-right text-slate-500"
                    >
                      {item.stock}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
            Nenhum item vinculado a esta mensagem.
          </p>
        )}
      </div>

      {isSent || message.status === "excluido" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
          <p className="text-xs text-slate-600">
            {message.status === "excluido"
              ? "Esta mensagem está na lixeira: restaure na caixa de excluídos para editar ou enviar de novo."
              : `Enviado em ${formatDateTime(message.sent_at ?? message.created_at)}. O registro fica em E-mail → Enviados.`}
          </p>
          <Link
            href={message.status === "excluido" ? "/admin/email/excluidos" : "/admin/email/enviados"}
            className={buttonSecondary}
          >
            <Icon name="seta" className="h-4 w-4" />
            {message.status === "excluido" ? "Abrir Excluídos" : "Abrir Enviados"}
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
          <ModalForm
            label="Editar"
            title="Editar e-mail"
            description="Ajuste assunto, texto (com formatação, imagens e tabelas), prazo, destinatários e anexos."
            icon="editar"
            variant="secondary"
            size="lg"
            keepSearch
            keepOpenOnSubmit
          >
            <form action={updateEmailDraftAction} className="space-y-4">
              <input type="hidden" name="id" value={message.id} />
              <input type="hidden" name="origem" value={origin} />

              <div>
                <label className={labelClass} htmlFor={`assunto-${message.id}`}>
                  Assunto
                </label>
                <input
                  id={`assunto-${message.id}`}
                  name="subject"
                  required
                  maxLength={200}
                  defaultValue={message.subject}
                  className={inputClass}
                />
              </div>

              <EmailBodyEditor
                id={`corpo-${message.id}`}
                name="body_html"
                label="Corpo do e-mail"
                defaultValue={message.body_html}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor={`prazo-${message.id}`}>
                    PRAZO/NECESSIDADE
                  </label>
                  <select
                    id={`prazo-${message.id}`}
                    name="needed_by"
                    defaultValue={neededBy}
                    className={inputClass}
                  >
                    {EMAIL_NEED_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass} htmlFor={`prazo-data-${message.id}`}>
                    Data desejada (quando for data especificada)
                  </label>
                  <input
                    id={`prazo-data-${message.id}`}
                    name="needed_date"
                    type="date"
                    defaultValue={message.needed_date}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className={labelClass}>Para</p>
                  <ul className="space-y-1 rounded-lg border border-slate-200 px-3 py-2">
                    {to.length ? (
                      to.map((recipient) => (
                        <li key={recipient.address}>
                          <label className="flex items-start gap-2 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              name="keep_to"
                              value={recipient.address}
                              defaultChecked
                              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="min-w-0 break-words">{recipient.address}</span>
                          </label>
                        </li>
                      ))
                    ) : (
                      <li className="text-xs text-slate-500">Nenhum destinatário direto.</li>
                    )}
                  </ul>
                </div>
                <div>
                  <p className={labelClass}>Cc</p>
                  <ul className="space-y-1 rounded-lg border border-slate-200 px-3 py-2">
                    {cc.length ? (
                      cc.map((recipient) => (
                        <li key={recipient.address}>
                          <label className="flex items-start gap-2 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              name="keep_cc"
                              value={recipient.address}
                              defaultChecked
                              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="min-w-0 break-words">{recipient.address}</span>
                          </label>
                        </li>
                      ))
                    ) : (
                      <li className="text-xs text-slate-500">Nenhuma cópia.</li>
                    )}
                  </ul>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelClass} htmlFor={`extra-to-${message.id}`}>
                    Adicionar em Para
                  </label>
                  <input
                    id={`extra-to-${message.id}`}
                    name="extra_to"
                    placeholder="email@empresa.com.br"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor={`extra-to-name-${message.id}`}>
                    Nome (opcional)
                  </label>
                  <input
                    id={`extra-to-name-${message.id}`}
                    name="extra_to_name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor={`extra-cc-${message.id}`}>
                    Adicionar em Cc
                  </label>
                  <input
                    id={`extra-cc-${message.id}`}
                    name="extra_cc"
                    placeholder="copia@empresa.com.br"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <p className={labelClass}>Anexos</p>
                {message.attachments.length ? (
                  <ul className="space-y-1 rounded-lg border border-slate-200 px-3 py-2">
                    {message.attachments.map((attachment) => (
                      <li
                        key={attachment.id}
                        className="flex items-center justify-between gap-2 text-xs text-slate-700"
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Icon name="anexo" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{attachment.file_name}</span>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {kilobytes(attachment.size)}
                          </span>
                        </span>
                        <label className="inline-flex shrink-0 items-center gap-1 text-[11px] text-rose-700">
                          <input
                            type="checkbox"
                            name="remove_attachment"
                            value={attachment.id}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                          />
                          Remover
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-500">
                    Nenhum anexo nesta mensagem.
                  </p>
                )}
                <input
                  id={`anexos-${message.id}`}
                  name="attachments"
                  type="file"
                  multiple
                  accept=".pdf,.txt,.csv,.md,.json,.html,.png,.jpg,.jpeg,.webp,.gif"
                  className="mt-2 block w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 shadow-sm file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
                />
                <p className="mt-1 text-xs text-slate-500">
                  “Regerar com IA” adiciona os anexos novos e reescreve o texto com eles; as
                  alterações feitas acima são substituídas pela nova geração.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                <ModalCancel />
                <div className="flex flex-wrap items-center gap-2">
                  <PendingSubmit
                    className={buttonSecondary}
                    icon="admin"
                    pending={AI_PENDING}
                    formAction={regenerateEmailAction}
                  >
                    Regerar com IA
                  </PendingSubmit>
                  <PendingSubmit
                    className={buttonPrimary}
                    icon="check"
                    pending={{ title: "Salvando a prévia…", description: "As alterações ficam nos rascunhos." }}
                  >
                    Salvar
                  </PendingSubmit>
                </div>
              </div>
            </form>
          </ModalForm>

          <form action={regenerateEmailAction}>
            <input type="hidden" name="id" value={message.id} />
            <input type="hidden" name="origem" value={origin} />
            <PendingSubmit className={buttonSecondary} icon="admin" pending={AI_PENDING}>
              Gerar novamente
            </PendingSubmit>
          </form>

          {hideSaveDraft ? null : (
            <form action={saveEmailDraftAction}>
              <input type="hidden" name="id" value={message.id} />
              <button type="submit" className={buttonSecondary}>
                <Icon name="editar" className="h-4 w-4" />
                Salvar rascunho
              </button>
            </form>
          )}

          <form action={sendEmailAction}>
            <input type="hidden" name="id" value={message.id} />
            <input type="hidden" name="origem" value={origin} />
            <PendingSubmit className={buttonPrimary} icon="email" pending={SEND_PENDING}>
              Enviar agora
            </PendingSubmit>
          </form>

          <ConfirmAction
            action={deleteEmailMessageAction}
            fields={{ id: message.id, origem: origin === "modal" ? "rascunho" : "previa" }}
            label="Excluir"
            title="Mover para excluídos"
            description={message.subject}
            warning="A mensagem sai dos rascunhos e vai para a caixa de excluídos, onde pode ser restaurada ou apagada de vez."
            iconOnly
            triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
          />
        </div>
      )}
    </div>
  );
}
