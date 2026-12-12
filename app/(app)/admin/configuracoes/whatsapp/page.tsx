import { headers } from "next/headers";
import {
  saveWhatsappCallbackUrlAction,
  saveWhatsappCredentialsAction,
  saveWhatsappIntakeInstructionsAction,
  saveWhatsappVerifyTokenAction,
  testWhatsappWebhookAction,
} from "@/lib/actions";
import { isPrimaryAdmin, requireAdmin } from "@/lib/auth";
import { WHATSAPP_INBOX_PATH } from "@/lib/routes";
import { whatsappIntakeInstructions } from "@/lib/settings";
import {
  WHATSAPP_WEBHOOK_PATH,
  ensureWhatsappVerifyToken,
  listWhatsappMessages,
  maskSecret,
  whatsappCallbackUrl,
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
import { WhatsappSendTest } from "@/components/whatsapp-send-test";
import { ServiceStatus } from "@/components/service-status";

/**
 * Configurações do WhatsApp: o endereço de retorno de chamada (webhook) que a
 * Meta chama, o token da verificação, as credenciais do envio e as mensagens
 * recebidas e enviadas.
 *
 * O endereço é do próprio site (`/api/whatsapp/webhook`). Sem ele fixado pelo
 * administrador primário, o sistema usa o host do acesso em curso.
 *
 * Cada teste fica dentro do cartão que ele confere: a verificação, no cartão do
 * endereço e do token; o envio, no cartão das credenciais.
 */
export default async function WhatsappSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const read = (key: string): string => (typeof params[key] === "string" ? params[key] : "");
  const ok = read("ok");
  const erro = read("erro");
  const motivo = read("motivo");
  const verificacao = read("verificacao");
  const verStatus = read("status");
  const verMs = read("ms");
  const verResposta = read("resposta");

  // O token é criado na primeira abertura, para o endereço já funcionar na Meta.
  ensureWhatsappVerifyToken();
  const token = whatsappVerifyToken();
  const credentials = whatsappCredentials();
  const ready = Boolean(credentials.phoneNumberId && credentials.accessToken);
  const messages = listWhatsappMessages(20);
  const total = whatsappMessageCount();
  const instructions = whatsappIntakeInstructions();
  const primary = isPrimaryAdmin(admin);

  // Endereço automático: o host do acesso, que atrás de proxy/túnel não é o interno.
  const store = await headers();
  const host = store.get("x-forwarded-host") ?? store.get("host") ?? "127.0.0.1:3001";
  const local = host.startsWith("127.0.0.1") || host.startsWith("localhost");
  const proto = store.get("x-forwarded-proto") ?? (local ? "http" : "https");
  const detected = `${proto}://${host}${WHATSAPP_WEBHOOK_PATH}`;
  const fixed = whatsappCallbackUrl();
  const callbackUrl = fixed || detected;

  // O mesmo pedido que a Meta faz na verificação, para abrir no navegador.
  const testUrl = `${callbackUrl}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(
    token,
  )}&hub.challenge=12345`;

  const errorText: Record<string, string> = {
    instrucoes: "O prompt precisa ter pelo menos 20 caracteres; nada foi alterado.",
    token: "O token precisa ter de 6 a 120 caracteres; nada foi alterado.",
    callback: "Informe o endereço completo, começando com https://; nada foi alterado.",
    callback_caminho: `O endereço precisa terminar com ${WHATSAPP_WEBHOOK_PATH}; nada foi alterado.`,
    callback_permissao: "Somente o administrador primário altera a URL de retorno de chamada.",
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
      />

      {ok === "token" ? (
        <div className="alert-inline alert-inline-success">Token de verificação salvo.</div>
      ) : null}

      {ok === "callback" ? (
        <div className="alert-inline alert-inline-success">
          URL de retorno de chamada salva. Cole o mesmo endereço no painel da Meta.
        </div>
      ) : null}

      {ok === "credenciais" ? (
        <div className="alert-inline alert-inline-success">Credenciais do WhatsApp salvas.</div>
      ) : null}

      {ok === "instrucoes" ? (
        <div className="alert-inline alert-inline-success">
          Prompt da análise das mensagens salvo.
        </div>
      ) : null}

      {feedback ? <div className="alert-inline alert-inline-error">{feedback}</div> : null}

      <ServiceStatus
        className="mb-3 p-4"
        description="Resumo da integração com o WhatsApp: o endereço que a Meta chama, o token da verificação, as credenciais do envio e as mensagens guardadas."
        items={[
          {
            name: "Endereço de retorno de chamada",
            description: "Endereço do site que a Meta chama para entregar as mensagens.",
            status: fixed ? "Fixo" : "Automático",
            tone: "ok",
          },
          {
            name: "Token de verificação",
            description: "Valor que a Meta envia na verificação do endereço.",
            status: token ? "Salvo" : "Ausente",
            tone: token ? "ok" : "warn",
          },
          {
            name: "Credenciais do envio",
            description: "ID do número e token de acesso da Cloud API.",
            status: ready ? "Prontas" : "Faltam",
            tone: ready ? "ok" : "warn",
          },
          {
            name: "Mensagens guardadas",
            description: "Mensagens recebidas e enviadas guardadas no banco.",
            status: String(total),
            tone: "ok",
            action: (
              <a href={WHATSAPP_INBOX_PATH} className={buttonSecondary}>
                <Icon name="seta" className="h-4 w-4" />
                Abrir caixa de entrada
              </a>
            ),
          },
        ]}
        note="A Meta só entrega mensagens com o endereço e o token cadastrados no painel dela. O envio exige o ID do número e o token de acesso."
      />

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Card className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Endereço de retorno de chamada</h2>
              <p className="mt-1 text-xs text-slate-500">
                É o endereço do site que a Meta “bate” quando um cliente manda mensagem para o
                número. Ela faz um <code>POST</code> em <code>{WHATSAPP_WEBHOOK_PATH}</code> com o
                texto, o número e o nome do perfil; esse caminho grava a mensagem e a traz para a
                caixa de entrada. Sem este endereço salvo no painel da Meta, nada chega ao sistema.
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
            {primary ? (
              <form
                action={saveWhatsappCallbackUrlAction}
                className="flex flex-wrap items-start gap-2"
              >
                <input
                  id="whatsapp-callback-url"
                  name="callback_url"
                  defaultValue={fixed}
                  placeholder={detected}
                  autoComplete="off"
                  spellCheck={false}
                  className={`${inputClass} min-w-0 flex-1 font-mono text-xs`}
                />
                <button type="submit" className={buttonPrimary}>
                  <Icon name="check" className="h-4 w-4" />
                  Salvar endereço
                </button>
              </form>
            ) : (
              <input
                id="whatsapp-callback-url"
                value={callbackUrl}
                readOnly
                disabled
                aria-describedby="whatsapp-callback-help"
                className={`${inputClass} cursor-not-allowed bg-slate-100 font-mono text-xs text-slate-500`}
              />
            )}
            <p id="whatsapp-callback-help" className="mt-1 text-xs text-slate-500">
              {primary ? (
                <>
                  Em branco, vale o host do acesso em curso. O endereço fixo evita recadastrar o
                  webhook quando o domínio muda; precisa terminar com{" "}
                  <code>{WHATSAPP_WEBHOOK_PATH}</code>.{" "}
                </>
              ) : (
                <>Somente o administrador primário altera este endereço. </>
              )}
              Em uso agora: <span className="break-all font-mono">{callbackUrl}</span>.
            </p>
            {primary && fixed ? (
              <form action={saveWhatsappCallbackUrlAction} className="mt-2">
                <input type="hidden" name="callback_url" value="" />
                <button type="submit" className={buttonSecondary}>
                  <Icon name="seta" className="h-4 w-4" />
                  Usar endereço automático
                </button>
              </form>
            ) : null}
            <p className="mt-2 text-xs text-slate-500">
              No painel da Meta, em WhatsApp → Configuração da API → Webhook, cole este endereço no
              campo <strong>URL de retorno de chamada</strong> e o token abaixo em
              <strong> Verificar token</strong>.
            </p>
          </div>

          <form
            action={saveWhatsappVerifyTokenAction}
            className="mt-4 border-t border-slate-100 pt-4"
          >
            <label className={labelClass} htmlFor="whatsapp-verify-token">
              Token de verificação
            </label>
            <div className="flex flex-wrap items-start gap-2">
              <input
                id="whatsapp-verify-token"
                name="verify_token"
                defaultValue={token}
                minLength={6}
                maxLength={120}
                autoComplete="off"
                spellCheck={false}
                className={`${inputClass} min-w-0 flex-1 font-mono`}
              />
              <button type="submit" className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar token
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              A Meta manda este valor em <code>hub.verify_token</code> na verificação do webhook. O
              código compara o valor recebido com o token salvo (aqui ou em{" "}
              <code>WHATSAPP_VERIFY_TOKEN</code>): se for igual, responde <code>200</code> com o
              <code> hub.challenge</code>; se não, responde <code>403</code> e o webhook não é
              ativado.
            </p>
          </form>

          <section className="mt-4 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-semibold text-slate-900">Teste de verificação</h3>
              {verificacao === "ok" ? (
                <span className={`${cellTag} bg-emerald-50 text-emerald-700 ring-emerald-200`}>
                  Aprovado
                </span>
              ) : verificacao === "erro" ? (
                <span className={`${cellTag} bg-rose-50 text-rose-700 ring-rose-200`}>
                  Recusado
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Faz a mesma requisição que a Meta faz ao salvar o webhook: <code>GET</code> no
              endereço acima com <code>hub.mode=subscribe</code>, o token acima em{" "}
              <code>hub.verify_token</code> e <code>hub.challenge=12345</code>. A resposta certa é{" "}
              <strong>200</strong> com o texto <strong>12345</strong>.
            </p>

            {verificacao === "ok" ? (
              <div className="alert-inline alert-inline-success mt-3">
                Resposta {verStatus || "200"} em {verMs || "—"} ms
                {verResposta ? `, com o texto “${verResposta}”` : ""}. O endereço e o token estão
                certos.
              </div>
            ) : null}

            {verificacao === "erro" ? (
              <div className="alert-inline alert-inline-error mt-3">
                {motivo || "A requisição não passou."}
                {verStatus ? ` Status ${verStatus}.` : ""} Confira se o token acima é o mesmo do
                painel da Meta e se o endereço abre de fora da sua máquina.
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <form action={testWhatsappWebhookAction}>
                <button type="submit" className={buttonPrimary}>
                  <Icon name="check" className="h-4 w-4" />
                  Rodar teste
                </button>
              </form>
              <a href={testUrl} target="_blank" rel="noreferrer" className={buttonSecondary}>
                <Icon name="seta" className="h-4 w-4" />
                Abrir em nova aba
              </a>
            </div>
            <p className="mt-2 break-all font-mono text-[11px] text-slate-400">{callbackUrl}</p>
          </section>
        </Card>

        <Card className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Credenciais do envio</h2>
              <p className="mt-1 text-xs text-slate-500">
                Dados do aplicativo da Meta usados para enviar mensagens pelo site. O token de
                acesso permanente sai do Usuário do sistema, no Business Suite, com as permissões{" "}
                <code>whatsapp_business_messaging</code> e{" "}
                <code>whatsapp_business_management</code>.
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
            <div className="grid gap-3">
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

          <section className="mt-4 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-semibold text-slate-900">Teste de envio</h3>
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
            <p className="mt-1 text-xs text-slate-500">
              Envio de texto livre pela Cloud API com os dados acima, e a lista das mensagens
              recebidas e enviadas. Cada linha tem o botão <strong>Reenviar</strong>, que manda o
              mesmo texto para o mesmo número.
            </p>
            <div className="mt-3">
              <WhatsappSendTest
                messages={messages}
                total={total}
                ok={ok}
                erro={erro}
                motivo={motivo}
                ready={ready}
              />
            </div>
          </section>
        </Card>
      </div>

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
