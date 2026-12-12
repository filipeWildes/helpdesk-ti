import { sendWhatsappMessageAction } from "@/lib/actions";
import { Icon } from "./icons";
import { buttonPrimary, inputClass, labelClass } from "./ui";

/**
 * Teste de envio do WhatsApp, dentro do cartão das credenciais: o quadro
 * **Enviar mensagem** manda texto livre pela Cloud API.
 *
 * A tela fica em Administração → Configurações → WhatsApp. O resultado do envio
 * volta na URL (`?teste=1&ok=…` ou `?teste=1&erro=…`).
 */
export function WhatsappSendTest({
  ok,
  erro,
  motivo,
  ready,
}: {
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
    ) : erro === "envio" ? (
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
    </div>
  );
}
