import { headers } from "next/headers";
import {
  saveWhatsappCredentialsAction,
  saveWhatsappIntakeInstructionsAction,
  saveWhatsappVerifyTokenAction,
  sendWhatsappMessageAction,
} from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { WHATSAPP_INBOX_PATH } from "@/lib/routes";
import { whatsappIntakeInstructions } from "@/lib/settings";
import { formatDateTime } from "@/lib/types";
import {
  WHATSAPP_WEBHOOK_PATH,
  ensureWhatsappVerifyToken,
  listWhatsappMessages,
  maskSecret,
  whatsappCredentials,
  whatsappKindLabel,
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
    dados_envio: "Informe o número e o texto da mensagem.",
    envio: `A Meta recusou o envio: ${motivo || "sem detalhe."}`,
  };

  return (
    <>
      <PageHeader
        title="Configurações do WhatsApp"
        subtitle="Endereço de retorno de chamada (webhook), credenciais e mensagens usados pela Meta para integrar o WhatsApp ao sistema."
      />

      {ok === "token" ? (
        <div className="alert-inline alert-inline-success">Token de verificação salvo.</div>
      ) : null}

      {ok === "credenciais" ? (
        <div className="alert-inline alert-inline-success">Credenciais do WhatsApp salvas.</div>
      ) : null}

      {ok === "enviada" ? (
        <div className="alert-inline alert-inline-success">Mensagem enviada pela Cloud API.</div>
      ) : null}

      {ok === "instrucoes" ? (
        <div className="alert-inline alert-inline-success">
          Prompt da análise das mensagens salvo.
        </div>
      ) : null}

      {erro ? (
        <div className="alert-inline alert-inline-error">{errorText[erro] ?? "Nada foi alterado."}</div>
      ) : null}

      {erro === "envio" ? (
        <div className="alert-inline alert-inline-warning">
          Texto livre só pode ser enviado até 24 horas depois da última mensagem do cliente. Depois
          desse prazo, a Meta exige um modelo (template) aprovado no painel.
        </div>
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

      <Card className="mt-3 p-4">
        <h2 className="font-semibold text-slate-900">Enviar mensagem</h2>
        <p className="mt-1 text-xs text-slate-500">
          Envio de texto livre pela Cloud API. Use o número com DDD e código do país (só o DDD já
          recebe o 55). A Meta aceita texto livre até 24 horas depois da última mensagem do cliente.
        </p>

        <form action={sendWhatsappMessageAction} className="mt-3 grid gap-3 md:grid-cols-4">
          <div className="md:col-span-1">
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
          <div className="md:col-span-3">
            <label className={labelClass} htmlFor="whatsapp-send-body">
              Mensagem
            </label>
            <div className="flex flex-wrap items-end gap-2">
              <input
                id="whatsapp-send-body"
                name="body"
                maxLength={4096}
                autoComplete="off"
                placeholder="Texto da mensagem"
                className={`${inputClass} min-w-64 flex-1`}
              />
              <button type="submit" className={buttonPrimary}>
                <Icon name="seta" className="h-4 w-4" />
                Enviar
              </button>
            </div>
          </div>
        </form>
      </Card>

      <Card className="mt-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Mensagens</h2>
            <p className="mt-1 text-xs text-slate-500">
              As últimas {messages.length} de {total} {total === 1 ? "mensagem" : "mensagens"}{" "}
              recebidas pela Meta e enviadas por esta tela. O texto chega como dado, sem gerar
              chamado automaticamente.
            </p>
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
          {messages.length ? (
            <div className="table-scroll max-h-96 overflow-auto">
              <table
                data-columns-table
                className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
              >
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">
                      Nº
                    </th>
                    <th data-column="data" className="px-3 py-3">
                      Data
                    </th>
                    <th data-column="direcao" className="px-3 py-3">
                      Direção
                    </th>
                    <th data-column="numero_origem" className="px-3 py-3">
                      Número
                    </th>
                    <th data-column="nome" className="px-3 py-3">
                      Nome
                    </th>
                    <th data-column="tipo" className="px-3 py-3">
                      Tipo
                    </th>
                    <th data-column="mensagem" className="w-full px-3 py-3">
                      Mensagem
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {messages.map((message) => (
                    <tr key={message.id} className="align-middle hover:bg-slate-50">
                      <td
                        data-column="numero"
                        data-row-number
                        className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                      />
                      <td
                        data-column="data"
                        className="whitespace-nowrap px-3 py-3 text-xs text-slate-600"
                      >
                        {formatDateTime(message.received_at)}
                      </td>
                      <td data-column="direcao" className="whitespace-nowrap px-3 py-3">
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
                        className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-700"
                      >
                        {message.phone}
                      </td>
                      <td data-column="nome" className="px-3 py-3">
                        <p className="font-medium text-slate-800">{message.name || "—"}</p>
                      </td>
                      <td data-column="tipo" className="whitespace-nowrap px-3 py-3">
                        <span
                          className={`${cellTag} ${
                            message.kind === "text"
                              ? "bg-slate-50 text-slate-700 ring-slate-200"
                              : "bg-violet-50 text-violet-700 ring-violet-200"
                          }`}
                        >
                          {whatsappKindLabel(message.kind)}
                        </span>
                      </td>
                      <td data-column="mensagem" className="px-3 py-3">
                        <p className="break-words text-slate-700">{message.body || "—"}</p>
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
                conectado aparecem aqui. As enviadas por esta tela também entram na lista.
              </p>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
