import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { listFailedEmailMessages } from "@/lib/email";
import { retryFailedEmailAction } from "@/lib/controllers/email";
import { EMAIL_PATH } from "@/lib/routes";
import { Card, EmptyState, PageHeader, cellTag } from "@/components/ui";
import { Icon } from "@/components/icons";

const PATH = "/admin/email/falhas";

/** Data e hora curtas de uma falha. */
function failureDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toLocaleDateString("pt-BR")} ${date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

/**
 * Fila de reenvio: rascunhos que o Microsoft 365 recusou.
 *
 * O motivo fica guardado na mensagem e a contagem de tentativas cresce a cada
 * recusa. “Tentar de novo” usa o mesmo envio da prévia; se passar, o e-mail sai
 * da lista e vai para Enviados.
 */
export default async function EmailFailedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const erro = typeof params.erro === "string" ? params.erro : "";
  const messages = listFailedEmailMessages();

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Falhas de envio"
        subtitle={`${messages.length} ${
          messages.length === 1 ? "e-mail não saiu" : "e-mails não saíram"
        } · a prévia continua salva; confira o motivo e tente de novo.`}
      />

      {erro === "envio" ? (
        <div className="alert-inline alert-inline-error">
          O Microsoft 365 recusou o envio de novo. Confira o motivo na linha e, se precisar,
          ajuste o remetente ou as credenciais em Configurações de e-mail.
        </div>
      ) : null}

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-bold text-slate-900">Tentativas que falharam</h2>
            <p className="text-xs text-slate-500">
              O reenvio usa o remetente resolvido agora. Nada é perdido: destinatários, itens e
              anexos continuam na prévia.
            </p>
          </div>
          <span className="text-xs text-slate-500">{messages.length} na fila</span>
        </div>

        {messages.length ? (
          <div className="table-scroll">
            <table className="w-full min-w-[52rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2">Assunto</th>
                  <th className="px-4 py-2">Modelo</th>
                  <th className="px-4 py-2">Motivo da falha</th>
                  <th className="px-4 py-2">Tentativas</th>
                  <th className="px-4 py-2">Última falha</th>
                  <th className="px-4 py-2">Ações</th>
                </tr>
              </thead>
              <tbody>
                {messages.map((message) => (
                  <tr key={message.id} className="border-b border-slate-100 align-top">
                    <td className="px-4 py-2 font-medium text-slate-800">{message.subject}</td>
                    <td className="px-4 py-2 text-xs text-slate-600">{message.type_label}</td>
                    <td className="max-w-[26rem] px-4 py-2 text-xs text-rose-700">{message.error}</td>
                    <td className="px-4 py-2 text-xs text-slate-600">
                      <span className={cellTag}>{message.send_attempts}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-600">
                      {failureDate(message.last_error_at)}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <form action={retryFailedEmailAction}>
                          <input type="hidden" name="id" value={message.id} />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            <Icon name="seta" className="h-3.5 w-3.5" />
                            Tentar de novo
                          </button>
                        </form>
                        <Link
                          href={`${EMAIL_PATH}/previa/${message.id}`}
                          className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Icon name="editar" className="h-3.5 w-3.5" />
                          Abrir prévia
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Nenhuma falha de envio"
            description="Quando o Microsoft 365 recusar um e-mail, ele aparece aqui com o motivo e o botão de reenvio."
            action={
              <Link
                href={`${EMAIL_PATH}/rascunhos`}
                className="text-sm font-semibold text-indigo-700 hover:text-indigo-600"
              >
                Ver rascunhos
              </Link>
            }
          />
        )}
      </Card>

      <p className="mt-3 text-xs text-slate-500">
        Página {PATH} · a mensagem só sai daqui quando o Graph aceita o envio (HTTP 202).
      </p>
    </div>
  );
}
