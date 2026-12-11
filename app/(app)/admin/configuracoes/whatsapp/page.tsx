import { headers } from "next/headers";
import {
  saveWhatsappCredentialsAction,
  saveWhatsappIntakeInstructionsAction,
  saveWhatsappVerifyTokenAction,
} from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { WHATSAPP_INBOX_PATH } from "@/lib/routes";
import { whatsappIntakeInstructions } from "@/lib/settings";
import {
  WHATSAPP_WEBHOOK_PATH,
  ensureWhatsappVerifyToken,
  listWhatsappMessages,
  maskSecret,
  whatsappCredentials,
  whatsappMessageCount,
  whatsappVerifyToken,
} from "@/lib/whatsapp";
import {
  Card,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  cellTag,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { WhatsappSendTestModal } from "@/components/whatsapp-send-test-modal";

/**
 * Configurações do WhatsApp: o endereço de retorno de chamada (webhook) que a
 * Meta chama, o token da verificação, as credenciais do envio e as mensagens
 * recebidas e enviadas.
 *
 * O endereço é do próprio site (`/api/whatsapp/webhook`); a Meta só o chama
 * depois de verificá-lo com o token salvo aqui.
 */
export default async function WhatsappSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const read = (key: string): string => (typeof params[key] === "string" ? params[key] : "");
  const ok = read("ok");
  const erro = read("erro");
  const motivo = read("motivo");

  // O token é criado na primeira abertura, para o endereço já funcionar na Meta.
  ensureWhatsappVerifyToken();
  const token = whatsappVerifyToken();
  const credentials = whatsappCredentials();
  const ready = Boolean(credentials.phoneNumberId && credentials.accessToken);
  const messages = listWhatsappMessages(20);
  const total = whatsappMessageCount();
  const instructions = whatsappIntakeInstructions();

  // Origem pública da tela: atrás de proxy/túnel, o host interno não serve.
  const store = await headers();
  const host = store.get("x-forwarded-host") ?? store.get("host") ?? "127.0.0.1:3001";
  const local = host.startsWith("127.0.0.1") || host.startsWith("localhost");
  const proto = store.get("x-forwarded-proto") ?? (local ? "http" : "https");
  const callbackUrl = `${proto}://${host}${WHATSAPP_WEBHOOK_PATH}`;

  // O mesmo pedido que a Meta faz na verificação, para abrir no navegador.
  const testUrl = `${callbackUrl}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(
    token,
  )}&hub.challenge=12345`;

  const errorText: Record<string, string> = {
    instrucoes: "O prompt precisa ter pelo menos 20 caracteres; nada foi alterado.",
    token: "O token precisa ter de 6 a 120 caracteres; nada foi alterado.",
    numero_id: "O ID do número deve ter só dígitos; nada foi alterado.",
    token_acesso: "O token de acesso tem menos de 20 caracteres; nada foi alterado.",
    segredo: "A chave secreta do app tem menos de 16 caracteres; nada foi alterado.",
  };
  const feedback = errorText[erro] ? errorText[erro] : "";

  return (
    <>
      <PageHeader
        title="Configurações do WhatsApp"
        subtitle="Endereço de retorno de chamada (webhook), credenciais e mensagens usados pela Meta para integrar o WhatsApp ao sistema."
        action={
          <WhatsappSendTestModal
            messages={messages}
            total={total}
            ok={ok}
            erro={erro}
            motivo={motivo}
            defaultOpen={read("teste") === "1"}
          />
        }
      />

      {ok === "token" ? (
        <div className="alert-inline alert-inline-success">Token de verificação salvo.</div>
      ) : null}

      {ok === "credenciais" ? (
        <div className="alert-inline alert-inline-success">Credenciais do WhatsApp salvas.</div>
      ) : null}

      {ok === "instrucoes" ? (
        <div className="alert-inline alert-inline-success">
          Prompt da análise das mensagens salvo.
        </div>
      ) : null}

      {feedback ? (
        <div className="alert-inline alert-inline-error">{feedback}</div>
      ) : null}

      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Endereço de retorno de chamada</h2>
            <p className="mt-1 text-xs text-slate-500">
              É um endereço do próprio site, que já responde à verificação e recebe as mensagens.
              Ele não vem pronto da Meta: ela só passa a chamar este caminho depois de verificar o
              token abaixo.
            </p>
          </div>
          <span
            className={`${cellTag} ${
              token
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-amber-50 text-amber-700 ring-amber-200"
            }`}
          >
            {token ? "Token salvo" : "Sem token"}
          </span>
        </div>

        <div className="mt-4">
          <label className={labelClass} htmlFor="whatsapp-callback-url">
            URL de retorno de chamada (Callback URL)
          </label>
          <input
            id="whatsapp-callback-url"
            readOnly
            value={callbackUrl}
            className={`${inputClass} font-mono text-xs`}
          />
          <p className="mt-1 text-xs text-slate-500">
            No painel da Meta, em WhatsApp → Configuração da API, cole este endereço no campo
            <strong> URL de retorno de chamada</strong> e o token abaixo em
            <strong> Verificar token</strong>.
          </p>
        </div>

        <form
          action={saveWhatsappVerifyTokenAction}
          className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4"
        >
          <div className="min-w-64 flex-1">
            <label className={labelClass} htmlFor="whatsapp-verify-token">
              Token de verificação
            </label>
            <input
              id="whatsapp-verify-token"
              name="verify_token"
              defaultValue={token}
              minLength={6}
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
              className={`${inputClass} font-mono`}
            />
            <p className="mt-1 text-xs text-slate-500">
              A Meta envia este valor ao abrir a URL; se ele não conferir, a verificação é recusada.
              O valor pode vir daqui ou da variável <code>WHATSAPP_VERIFY_TOKEN</code> do ambiente —
              os dois são aceitos.
            </p>
          </div>
          <button type="submit" className={buttonPrimary}>
            <Icon name="check" className="h-4 w-4" />
            Salvar token
          </button>
        </form>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-semibold text-slate-700">
            Se a Meta mostrar 403 Forbidden na verificação
          </p>
          <p className="mt-1 text-xs text-slate-600">
            O token digitado no painel da Meta está diferente do token salvo aqui. Copie o valor do
            campo acima, cole em <strong>Verificar token</strong> e clique em verificar de novo.
            Você pode conferir o endereço antes, abrindo o teste abaixo: se a página mostrar{" "}
            <strong>12345</strong>, o endereço está certo e o que falta é igualar o token na Meta.
          </p>
          <a
            href={testUrl}
            target="_blank"
            rel="noreferrer"
            className={`${buttonSecondary} mt-2`}
          >
            <Icon name="seta" className="h-4 w-4" />
            Abrir teste de verificação
          </a>
        </div>
      </Card>

      <Card className="mt-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Credenciais do envio</h2>
            <p className="mt-1 text-xs text-slate-500">
              Dados do aplicativo da Meta usados para enviar mensagens pelo site. O token de acesso
              permanente sai do Usuário do sistema, no Business Suite, com as permissões{" "}
              <code>whatsapp_business_messaging</code> e <code>whatsapp_business_management</code>.
            </p>
          </div>
          <span
            className={`${cellTag} ${
              ready
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-amber-50 text-amber-700 ring-amber-200"
            }`}
          >
            {ready ? "Pronto para enviar" : "Falta credencial"}
          </span>
        </div>

        <form action={saveWhatsappCredentialsAction} className="mt-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="whatsapp-phone-number-id">
                ID do número (Phone Number ID)
              </label>
              <input
                id="whatsapp-phone-number-id"
                name="phone_number_id"
                defaultValue={credentials.phoneNumberId}
                inputMode="numeric"
                autoComplete="off"
                spellCheck={false}
                placeholder="Ex.: 123456789012345"
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="whatsapp-access-token">
                Token de acesso permanente
              </label>
              <input
                id="whatsapp-access-token"
                name="access_token"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  credentials.accessToken
                    ? `${maskSecret(credentials.accessToken)} (salvo)`
                    : "Cole o token do Usuário do sistema"
                }
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="whatsapp-app-secret">
                Chave secreta do app (opcional)
              </label>
              <input
                id="whatsapp-app-secret"
                name="app_secret"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  credentials.appSecret
                    ? `${maskSecret(credentials.appSecret)} (salvo)`
                    : "Confere a assinatura dos eventos"
                }
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              O ID do número fica em WhatsApp → Configuração da API, ao lado do número de teste ou
              do número real. Token e segredo em branco mantêm o valor já salvo; o segredo, quando
              preenchido, passa a exigir assinatura em cada evento.
            </p>
            <button type="submit" className={buttonPrimary}>
              <Icon name="check" className="h-4 w-4" />
              Salvar credenciais
            </button>
          </div>
        </form>

        <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
          Versão do Graph API: <span className="font-mono">{credentials.apiVersion}</span>
          {credentials.phoneNumberId ? (
            <>
              {" "}
              · Número: <span className="font-mono">{credentials.phoneNumberId}</span>
            </>
          ) : null}
          . As variáveis <code>WHATSAPP_PHONE_NUMBER_ID</code>,{" "}
          <code>WHATSAPP_ACCESS_TOKEN</code> e <code>WHATSAPP_APP_SECRET</code> também são aceitas
          no lugar dos campos.
        </div>
      </Card>

      <Card className="mt-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Prompt da análise das mensagens</h2>
            <p className="mt-1 text-xs text-slate-500">
              Vale para a caixa de entrada do módulo WhatsApp: o que conta como pedido, o que
              ignorar e como preencher o chamado. A mensagem analisada é tratada como dado.
            </p>
          </div>
          <a href={WHATSAPP_INBOX_PATH} className={buttonSecondary}>
            <Icon name="seta" className="h-4 w-4" />
            Abrir caixa de entrada
          </a>
        </div>

        <form action={saveWhatsappIntakeInstructionsAction} className="mt-4 space-y-3">
          <div>
            <label className={labelClass} htmlFor="whatsapp-intake-instructions">
              Instruções da IA ao ler as mensagens do WhatsApp
            </label>
            <textarea
              id="whatsapp-intake-instructions"
              name="instructions"
              rows={8}
              required
              minLength={20}
              maxLength={4000}
              defaultValue={instructions}
              className={`${inputClass} font-mono text-xs leading-relaxed`}
            />
            <p className="mt-1 text-xs text-slate-500">
              Cada linha é uma regra. Peça para a IA responder{" "}
              <code className="font-mono">create</code> igual a falso quando a mensagem não for um
              pedido de suporte.
            </p>
          </div>
          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button type="submit" className={buttonPrimary}>
              <Icon name="check" className="h-4 w-4" />
              Salvar prompt
            </button>
          </div>
        </form>
      </Card>

    </>
  );
}
