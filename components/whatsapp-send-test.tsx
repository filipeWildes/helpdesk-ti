import { resendWhatsappMessageAction, sendWhatsappMessageAction } from "@/lib/actions";
import { formatDateTime } from "@/lib/types";
import { whatsappKindLabel, type WhatsappMessage } from "@/lib/whatsapp";
import { Icon } from "./icons";
import { buttonPrimary, buttonSecondary, cellTag, inputClass, labelClass } from "./ui";

/**
 * Teste de envio do WhatsApp, dentro do cartão das credenciais: o quadro
 * **Enviar mensagem** manda texto livre pela Cloud API e o quadro **Mensagens**
 * lista o que a Meta entregou e o que o site enviou, com **Reenviar** em cada
 * linha.
 *
 * A tela fica em Administração → Configurações → WhatsApp. O resultado do envio
 * volta na URL (`?teste=1&ok=…` ou `?teste=1&erro=…`).
 */
export function WhatsappSendTest({
  messages,
  total,
  ok,
  erro,
  motivo,
  ready,
}: {
  messages: WhatsappMessage[];
  total: number;
  ok: string;
  erro: string;
  motivo: string;
  ready: boolean;
}) {
  const feedback =
    ok === "enviada" ? (
      <div className="alert-inline alert-inline-success">Mensagem enviada pela Cloud API.</div>
    ) : erro === "dados_envio" ? (
      <div className="alert-inline alert-inline-error">
        Informe o número e o texto da mensagem. Nada foi enviado.
      </div>
    ) : erro === "mensagem" ? (
      <div className="alert-inline alert-inline-error">
        Esta mensagem não existe mais na lista. Atualize a página.
      </div>
    ) : erro === "envio" || erro === "reenvio" ? (
      <>
        <div className="alert-inline alert-inline-error">
          A Meta recusou o envio: {motivo || "sem detalhe."}
        </div>
        <div className="alert-inline alert-inline-warning">
          Texto livre só pode ser enviado até 24 horas depois da última mensagem do cliente. Depois
          desse prazo, a Meta exige um modelo (template) aprovado no painel.
        </div>
      </>
    ) : null;

  return (
    <div className="space-y-3">
      {feedback}

      {ready ? null : (
        <div className="alert-inline alert-inline-warning">
          Falta o ID do número ou o token de acesso. Salve as credenciais acima antes de enviar.
        </div>
      )}

      <section className="rounded-xl border border-slate-200 p-4">
        <h3 className="font-semibold text-slate-900">Enviar mensagem</h3>
        <p className="mt-1 text-xs text-slate-500">
          Envio de texto livre pela Cloud API. Use o número com DDD e código do país (só o DDD já
          recebe o 55). A Meta aceita texto livre até 24 horas depois da última mensagem do
          cliente.
        </p>

        <form action={sendWhatsappMessageAction} className="mt-3 space-y-3">
          <div>
            <label className={labelClass} htmlFor="whatsapp-send-to">
              Número
            </label>
            <input
              id="whatsapp-send-to"
              name="to"
              inputMode="tel"
              autoComplete="off"
              placeholder="Ex.: 11 91234-5678"
              className={`${inputClass} font-mono text-xs`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="whatsapp-send-body">
              Mensagem
            </label>
            <textarea
              id="whatsapp-send-body"
              name="body"
              rows={3}
              maxLength={4096}
              autoComplete="off"
              placeholder="Texto da mensagem"
              className={inputClass}
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" className={buttonPrimary}>
              <Icon name="seta" className="h-4 w-4" />
              Enviar
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 p-4">
        <h3 className="font-semibold text-slate-900">Mensagens</h3>
        <p className="mt-1 text-xs text-slate-500">
          As últimas {messages.length} de {total} {total === 1 ? "mensagem" : "mensagens"}{" "}
          recebidas pela Meta e enviadas por esta tela. O botão <strong>Reenviar</strong> manda o
          mesmo texto de novo para o mesmo número.
        </p>

        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
          {messages.length ? (
            <div className="table-scroll max-h-72 overflow-auto">
              <table
                data-columns-table
                className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
              >
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th data-column="numero" data-sort="none" className="w-10 px-2 py-2 text-center">
                      Nº
                    </th>
                    <th data-column="data" className="whitespace-nowrap px-2 py-2">
                      Data
                    </th>
                    <th data-column="direcao" className="px-2 py-2">
                      Direção
                    </th>
                    <th data-column="numero_origem" className="px-2 py-2">
                      Número
                    </th>
                    <th data-column="mensagem" className="px-2 py-2">
                      Mensagem
                    </th>
                    <th data-column="acoes" className="px-2 py-2">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {messages.map((message) => (
                    <tr key={message.id} className="align-middle hover:bg-slate-50">
                      <td
                        data-column="numero"
                        data-row-number
                        className="px-2 py-2 text-center text-xs text-slate-500 tabular-nums"
                      />
                      <td
                        data-column="data"
                        className="whitespace-nowrap px-2 py-2 text-xs text-slate-600"
                      >
                        {formatDateTime(message.received_at)}
                      </td>
                      <td data-column="direcao" className="whitespace-nowrap px-2 py-2">
                        <span
                          className={`${cellTag} ${
                            message.direction === "out"
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                              : "bg-sky-50 text-sky-700 ring-sky-200"
                          }`}
                        >
                          {message.direction === "out" ? "Enviada" : "Recebida"}
                        </span>
                      </td>
                      <td
                        data-column="numero_origem"
                        className="whitespace-nowrap px-2 py-2 font-mono text-xs text-slate-700"
                      >
                        {message.phone}
                        {message.name ? (
                          <span className="block font-sans text-[11px] text-slate-500">
                            {message.name}
                          </span>
                        ) : null}
                      </td>
                      <td data-column="mensagem" className="px-2 py-2">
                        <p className="break-words text-xs text-slate-700">{message.body || "—"}</p>
                      </td>
                      <td data-column="acoes" className="whitespace-nowrap px-2 py-2">
                        {message.body ? (
                          <form action={resendWhatsappMessageAction}>
                            <input type="hidden" name="id" value={message.id} />
                            <button type="submit" className={`${buttonSecondary} whitespace-nowrap`}>
                              <Icon name="seta" className="h-4 w-4" />
                              Reenviar
                            </button>
                          </form>
                        ) : (
                          <span className="text-xs text-slate-400">Sem texto</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">Nenhuma mensagem</p>
              <p className="mt-1 text-sm text-slate-500">
                Depois de verificar a URL e o token no painel da Meta, as mensagens do número
                conectado aparecem aqui. As enviadas por este quadro também entram na lista.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
