import { sendWhatsappMessageAction } from "@/lib/actions";
import { Icon } from "./icons";
import { ModalCancel, ModalForm } from "./modal-form";
import { buttonPrimary, inputClass, labelClass } from "./ui";

/**
 * Teste de envio do WhatsApp em modal: o botão **Teste de envio** fica no fim do
 * cartão **Credenciais do envio** e a janela traz o quadro **Enviar mensagem**,
 * que manda texto livre pela Cloud API.
 *
 * A tela fica em Administração → Configurações → WhatsApp. O resultado do envio
 * volta na URL (`?teste=1&ok=…` ou `?teste=1&erro=…`), fecha a janela e aparece
 * como aviso dentro do cartão.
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
      <div className="space-y-2">
        <div className="alert-inline alert-inline-error">
          A Meta recusou o envio: {motivo || "sem detalhe."}
        </div>
        <div className="alert-inline alert-inline-warning">
          Texto livre só pode ser enviado até 24 horas depois da última mensagem do cliente. Depois
          desse prazo, a Meta exige um modelo (template) aprovado no painel.
        </div>
      </div>
    ) : null;

  return (
    <div className="mt-3 space-y-3">
      {feedback}

      {ready ? null : (
        <div className="alert-inline alert-inline-warning">
          Falta o ID do número ou o token de acesso. Salve as credenciais acima antes de enviar.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-xs text-slate-500">
          Abre a janela de envio de texto livre pela Cloud API com os dados acima. A Meta aceita
          texto livre até 24 horas depois da última mensagem do cliente.
        </p>
        <ModalForm
          label="Teste de envio"
          title="Enviar mensagem"
          description="Envio de texto livre pela Cloud API com as credenciais salvas nesta tela."
          icon="seta"
          variant="secondary"
        >
          <form action={sendWhatsappMessageAction} className="space-y-3">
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
              <p className="mt-1 text-xs text-slate-500">
                Use o número com DDD e código do país (só o DDD já recebe o 55).
              </p>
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
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <ModalCancel />
              <button type="submit" className={buttonPrimary} disabled={!ready}>
                <Icon name="seta" className="h-4 w-4" />
                Enviar
              </button>
            </div>
          </form>
        </ModalForm>
      </div>
    </div>
  );
}
