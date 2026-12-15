import Link from "next/link";
import { dismissIntakeItemAction, generateIntakeTicketAction } from "@/lib/actions";
import { STATUS_LABELS, formatDateTime, ticketCode, type TicketStatus } from "@/lib/types";
import { EmptyState } from "./ui";
import { Icon } from "./icons";
import { PendingSubmit } from "./email/pending-submit";
import { IntakeMessageModal } from "./intake-message-modal";

/** Uma mensagem lida pela IA, com o chamado aberto (quando houve) e o motivo. */
export interface IntakeEntryRow {
  id: number;
  source: "email" | "email-out" | "teams" | "whatsapp";
  sender_email: string;
  subject: string;
  created_at: string;
  skipped_reason: string;
  ticket_id: number | null;
  ticket_subject: string | null;
  ticket_description: string | null;
  ticket_status: string | null;
  /** Análise guardada (JSON), usada para abrir a leitura do e-mail. */
  analysis?: string;
  received_at?: string | null;
  /** Nome do remetente quando o número ou o e-mail está no cadastro. */
  sender_label?: string;
  /** Prévia da conversa, em uma linha, para a coluna Mensagem. */
  preview?: string;
  /** Valor total da requisição de compras em reais (caixa de entrada de e-mails). */
  purchase_amount?: number | null;
}

const TABLE_CLASS =
  "min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0";
const HEAD_CLASS = "text-left text-xs font-semibold uppercase tracking-wide text-slate-500";

/** Texto da mensagem guardado junto da análise da IA. */
function analysisText(analysis: string | undefined): string {
  if (!analysis) return "";
  try {
    const parsed = JSON.parse(analysis) as { text?: unknown };
    return typeof parsed.text === "string" ? parsed.text : "";
  } catch {
    return "";
  }
}

/** Resumo das entradas, com os quadros de números no padrão das listas. */
export function IntakeTotals({ values }: { values: Array<[string, number]> }) {
  return (
    <dl className="mt-4 grid gap-3 sm:grid-cols-3">
      {values.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-slate-200 px-3 py-3">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {label}
          </dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Tabela das últimas entradas analisadas, no padrão das listas do sistema
 * (coluna Nº, cabeçalho em caixa alta e células com divisórias). A mesma tabela
 * aparece na caixa de entrada de e-mails e na caixa de entrada do Teams.
 *
 * “Gerar chamado” não abre o chamado direto: manda a IA analisar a mensagem e o
 * histórico e abre o resumo do chamado já preenchido — o formulário de edição só
 * aparece em “Editar chamado” —, para o administrador ou o técnico conferir e enviar.
 */
export function IntakeEntriesTable({
  items,
  canGenerate,
  canDismiss = false,
  showSource = true,
  showSender = false,
  emptyTitle,
  emptyDescription,
}: {
  items: IntakeEntryRow[];
  canGenerate: boolean;
  /** O botão Dispensar aparece nas caixas de entrada de e-mail, Teams e WhatsApp. */
  canDismiss?: boolean;
  /** A coluna Origem sai nas telas de um canal só, onde ela é a mesma em toda linha. */
  showSource?: boolean;
  /**
   * A coluna Remetente aparece no WhatsApp e no Teams: mostra o nome do usuário
   * quando o contato está no cadastro e o número (ou e-mail) quando não está.
   */
  showSender?: boolean;
  emptyTitle: string;
  emptyDescription: string;
}) {
  if (!items.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="table-scroll table-fill overflow-x-auto">
      <table data-columns-table className={TABLE_CLASS}>
        <thead>
          <tr className={HEAD_CLASS}>
            <th data-column="numero" className="w-16 px-3 py-3 text-center">
              Nº
            </th>
            {showSource ? (
              <th data-column="origem" className="px-3 py-3">
                Origem
              </th>
            ) : null}
            {showSender ? (
              <th data-column="remetente" className="px-3 py-3">
                Remetente
              </th>
            ) : null}
            <th data-column="mensagem" className="px-5 py-3">
              Mensagem
            </th>
            <th data-column="chamado" className="px-3 py-3">
              Chamado
            </th>
            <th data-column="quando" className="px-3 py-3">
              Quando
            </th>
            <th data-column="acoes" className="px-5 py-3">
              Ações
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item, index) => {
            const sender = item.sender_email.trim();
            const body = analysisText(item.analysis);
            return (
              <tr key={item.id} className="align-middle hover:bg-slate-50">
                <td
                  data-column="numero"
                  className="px-3 py-2 text-center text-xs tabular-nums text-slate-500"
                >
                  {index + 1}
                </td>
                {showSource ? (
                  <td data-column="origem" className="whitespace-nowrap px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {item.source === "teams"
                        ? "Teams"
                        : item.source === "whatsapp"
                          ? "WhatsApp"
                          : item.source === "email-out"
                            ? "Caixa de saída"
                            : "E-mail"}
                    </span>
                  </td>
                ) : null}
                {showSender ? (
                  <td
                    data-column="remetente"
                    className="max-w-[12rem] truncate px-3 py-2 text-sm text-slate-700"
                    title={item.sender_label || sender}
                  >
                    {item.sender_label || sender || "—"}
                  </td>
                ) : null}
                <td data-column="mensagem" className="max-w-[26rem] px-5 py-2">
                  {body || item.source === "whatsapp" ? (
                    <IntakeMessageModal
                      subject={item.subject}
                      sender={item.sender_label || sender}
                      receivedAt={item.received_at ?? ""}
                      body={body}
                      // No WhatsApp a janela mostra a conversa do dia, lida na hora.
                      historyUrl={
                        item.source === "whatsapp"
                          ? `/api/whatsapp/history?id=${item.id}`
                          : undefined
                      }
                      label={
                        item.source === "whatsapp"
                          ? "do WhatsApp"
                          : item.source === "email-out"
                            ? "do e-mail enviado"
                            : item.source === "teams"
                              ? "do chat"
                              : "do e-mail"
                      }
                    />
                  ) : (
                    <p className="truncate font-medium text-slate-800">
                      {item.subject || "(sem assunto)"}
                    </p>
                  )}
                  {item.purchase_amount ? (
                    <p className="truncate text-xs font-semibold text-emerald-700">
                      Compra estimada:{" "}
                      {item.purchase_amount.toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      })}
                    </p>
                  ) : null}
                  {showSender ? (
                    item.preview ? (
                      <p className="line-clamp-2 text-xs text-slate-600">{item.preview}</p>
                    ) : null
                  ) : (
                    <p className="truncate text-xs text-slate-500">
                      {item.source === "email-out"
                        ? `Para: ${sender || "destinatário sem e-mail"}`
                        : sender || "remetente sem e-mail no cadastro"}
                    </p>
                  )}
                  {item.skipped_reason ? (
                    <p className="mt-1 text-xs text-amber-700">{item.skipped_reason}</p>
                  ) : null}
                </td>
                <td data-column="chamado" className="px-3 py-2">
                  {item.ticket_id ? (
                    <>
                      <Link
                        href={`/chamados/${item.ticket_id}`}
                        className="font-medium text-indigo-700 hover:underline"
                      >
                        {ticketCode(item.ticket_id)} ·{" "}
                        {item.ticket_status
                          ? STATUS_LABELS[item.ticket_status as TicketStatus]
                          : "—"}
                      </Link>
                      {item.ticket_description ? (
                        <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">
                          {item.ticket_description}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-xs text-slate-500">Não aberto</span>
                  )}
                </td>
                <td
                  data-column="quando"
                  className="whitespace-nowrap px-3 py-2 text-xs text-slate-500"
                >
                  {formatDateTime(item.created_at)}
                </td>
                <td data-column="acoes" className="px-5 py-2">
                  {item.ticket_id ? (
                    <span className="text-xs text-slate-500">Chamado aberto</span>
                  ) : canGenerate ? (
                    <div className="flex flex-nowrap items-center gap-1.5">
                      <form action={generateIntakeTicketAction}>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="origem" value={item.source} />
                        <PendingSubmit
                          className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100"
                          icon="check"
                          iconOnly
                          label="Gerar chamado"
                          pending={{
                            title: "Analisando a mensagem",
                            description:
                              "A IA lê o texto e o histórico e prepara o modal do chamado para você conferir.",
                          }}
                        />
                      </form>
                      {canDismiss ? (
                        <form action={dismissIntakeItemAction}>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="origem" value={item.source} />
                          <PendingSubmit
                            className="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                            icon="fechar"
                            iconOnly
                            label="Dispensar"
                          />
                        </form>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
