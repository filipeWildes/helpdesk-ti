import Link from "next/link";
import {
  deleteEmailMessageAction,
  purgeEmailMessageAction,
  restoreEmailMessageAction,
} from "@/lib/actions";
import { emailNeedLabel, type EmailMessageRow } from "@/lib/email";
import { ConfirmAction } from "@/components/confirm-action";
import { Icon } from "@/components/icons";
import { formatDateTime } from "@/lib/types";

const BASE_PATH: Record<string, string> = {
  rascunho: "/admin/email/rascunhos",
  enviado: "/admin/email/enviados",
  excluido: "/admin/email/excluidos",
};

const DATE_COLUMN: Record<string, string> = {
  rascunho: "Criado em",
  enviado: "Enviado em",
  excluido: "Excluído em",
};

/**
 * Lista das caixas de e-mail no padrão das demais listas do sistema: quadro com
 * rolagem própria, linhas compactas, Nº, prazo e ações. A prévia é aberta em
 * modal pelo botão de olho (`?ver=<id>`).
 */
export function EmailMessageTable({
  messages,
  mode,
}: {
  messages: EmailMessageRow[];
  mode: "rascunho" | "enviado" | "excluido";
}) {
  const base = BASE_PATH[mode] ?? BASE_PATH.rascunho;

  return (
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
            <th data-column="assunto" className="px-5 py-3">
              Assunto
            </th>
            <th data-column="tipo" className="px-3 py-3">
              Tipo
            </th>
            <th data-column="prazo" className="px-3 py-3">
              Prazo / necessidade
            </th>
            <th data-column="itens" className="px-3 py-3 text-center">
              Itens
            </th>
            <th data-column="destinatarios" className="px-3 py-3 text-center">
              Para / Cc
            </th>
            <th data-column="anexos" data-sort="none" className="px-3 py-3 text-center">
              Anexos
            </th>
            <th data-column="data" className="px-3 py-3">
              {DATE_COLUMN[mode] ?? "Data"}
            </th>
            <th data-column="acoes" data-sort="none" className="px-5 py-3">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {messages.map((message) => (
            <tr key={message.id} className="align-middle hover:bg-slate-50">
              <td
                data-column="numero"
                data-row-number
                className="px-3 py-2 text-center text-xs text-slate-500 tabular-nums"
              />
              <td data-column="assunto" className="max-w-[24rem] px-5 py-2">
                <Link href={`${base}?ver=${message.id}`} className="block min-w-0">
                  <span
                    className="block truncate font-medium text-slate-800 hover:text-indigo-700"
                    title={message.subject}
                  >
                    {message.subject}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {message.ai_source === "ia" ? "Corpo gerado por IA" : "Corpo pelo modelo"} ·{" "}
                    {message.area_label ?? "sem categoria"}
                  </span>
                </Link>
              </td>
              <td data-column="tipo" className="px-3 py-2 text-xs text-slate-600">
                {message.type_label}
              </td>
              <td data-column="prazo" className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">
                {emailNeedLabel(message.needed_by, message.needed_date)}
              </td>
              <td data-column="itens" className="px-3 py-2 text-center">
                <span
                  title={`${message.items_quantity} unidade(s)`}
                  className="inline-flex h-7 min-w-14 items-center justify-center whitespace-nowrap rounded-lg bg-slate-50 px-2 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
                >
                  {message.items_count}
                </span>
              </td>
              <td data-column="destinatarios" className="px-3 py-2 text-center">
                <span className="inline-flex h-7 min-w-20 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-slate-50 px-2 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                  {message.recipients_count}
                  {message.cc_count ? (
                    <span className="font-normal text-slate-500">/ {message.cc_count}</span>
                  ) : null}
                </span>
              </td>
              <td data-column="anexos" className="px-3 py-2 text-center">
                {message.attachments_count ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <Icon name="anexo" className="h-3.5 w-3.5 text-slate-500" />
                    {message.attachments_count}
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </td>
              <td
                data-column="data"
                className="whitespace-nowrap px-3 py-2 text-xs text-slate-500"
              >
                {formatDateTime(
                  (mode === "enviado"
                    ? message.sent_at
                    : mode === "excluido"
                      ? message.deleted_at
                      : message.created_at) ?? message.created_at,
                )}
              </td>
              <td data-column="acoes" className="px-5 py-2">
                <div className="flex flex-row flex-nowrap items-center gap-1.5">
                  <Link
                    href={`${base}?ver=${message.id}`}
                    title="Abrir prévia"
                    aria-label="Abrir prévia"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-100"
                  >
                    <Icon name="olho" className="h-4 w-4" />
                  </Link>

                  {mode === "excluido" ? (
                    <>
                      <form action={restoreEmailMessageAction}>
                        <input type="hidden" name="id" value={message.id} />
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
                        action={purgeEmailMessageAction}
                        fields={{ id: message.id }}
                        label="Excluir definitivamente"
                        title="Excluir definitivamente"
                        description={message.subject}
                        confirmLabel="Excluir definitivamente"
                        warning="A mensagem, os destinatários, os itens e os anexos são apagados do banco e não podem ser recuperados."
                        iconOnly
                        triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                      />
                    </>
                  ) : (
                    <ConfirmAction
                      action={deleteEmailMessageAction}
                      fields={{ id: message.id, origem: mode }}
                      label="Excluir"
                      title="Excluir e-mail"
                      description={message.subject}
                      warning="O e-mail vai para a caixa de excluídos, onde pode ser restaurado ou excluído definitivamente."
                      iconOnly
                      triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                    />
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
