import { purgeDismissedIntakeItemAction, restoreDismissedIntakeItemAction } from "@/lib/actions";
import { formatDateTime } from "@/lib/types";
import type { DismissedIntakeItem } from "@/lib/microsoft-intake";
import { ConfirmAction } from "./confirm-action";
import { Icon } from "./icons";

const TABLE_CLASS =
  "min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0";
const HEAD_CLASS = "text-left text-xs font-semibold uppercase tracking-wide text-slate-500";

/**
 * Tabela das entradas dispensadas (e-mail, Teams e WhatsApp), no padrão das
 * listas do sistema: quadro com rolagem própria, Nº, colunas ordenáveis e ação em
 * ícone. Restaurar devolve a mensagem para a caixa de entrada; nada é apagado.
 */
export function IntakeDismissedTable({
  items,
  source = "email",
}: {
  items: DismissedIntakeItem[];
  /** Canal da lixeira: decide a caixa de retorno e o texto das ações. */
  source?: "email" | "teams" | "whatsapp";
}) {
  const channel = source === "teams" ? "chat" : source === "whatsapp" ? "conversa" : "e-mail";
  return (
    <div className="table-scroll table-fill overflow-x-auto">
      <table data-columns-table className={TABLE_CLASS}>
        <thead>
          <tr className={HEAD_CLASS}>
            <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">
              Nº
            </th>
            <th data-column="mensagem" className="px-5 py-3">
              Mensagem
            </th>
            <th data-column="recebido" className="px-3 py-3">
              Recebido em
            </th>
            <th data-column="dispensado" className="px-3 py-3">
              Dispensado em
            </th>
            <th data-column="acoes" data-sort="none" className="px-5 py-3">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item, index) => (
            <tr key={item.id} className="align-middle hover:bg-slate-50">
              <td
                data-column="numero"
                className="px-3 py-2 text-center text-xs tabular-nums text-slate-500"
              >
                {index + 1}
              </td>
              <td data-column="mensagem" className="max-w-[26rem] px-5 py-2">
                <p className="truncate font-medium text-slate-800" title={item.subject}>
                  {item.subject || "(sem assunto)"}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {item.sender_email || "remetente sem e-mail no cadastro"}
                </p>
              </td>
              <td
                data-column="recebido"
                className="whitespace-nowrap px-3 py-2 text-xs text-slate-500"
              >
                {formatDateTime(item.received_at ?? item.created_at)}
              </td>
              <td
                data-column="dispensado"
                className="whitespace-nowrap px-3 py-2 text-xs text-slate-500"
              >
                {formatDateTime(item.dismissed_at)}
              </td>
              <td data-column="acoes" className="px-5 py-2">
                <div className="flex flex-nowrap items-center gap-1.5">
                  <form action={restoreDismissedIntakeItemAction}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="origem" value={source} />
                    <button
                      type="submit"
                      title="Restaurar para a caixa de entrada"
                      aria-label="Restaurar para a caixa de entrada"
                      className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100"
                    >
                      <Icon name="voltar" className="h-4 w-4" />
                    </button>
                  </form>
                  <ConfirmAction
                    action={purgeDismissedIntakeItemAction}
                    fields={{ id: item.id, origem: source }}
                    label="Excluir definitivamente"
                    title="Excluir definitivamente"
                    description={item.subject}
                    confirmLabel="Excluir definitivamente"
                    warning={`A ${channel} dispensada sai da lixeira e não volta para a caixa de entrada nem é lida de novo nas próximas verificações.`}
                    iconOnly
                    triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
