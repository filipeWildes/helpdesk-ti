import { headers } from "next/headers";
import { saveWhatsappVerifyTokenAction } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/types";
import {
  WHATSAPP_WEBHOOK_PATH,
  ensureWhatsappVerifyToken,
  listWhatsappMessages,
  whatsappKindLabel,
  whatsappMessageCount,
  whatsappVerifyToken,
} from "@/lib/whatsapp";
import { Card, PageHeader, buttonPrimary, cellTag, inputClass, labelClass } from "@/components/ui";
import { Icon } from "@/components/icons";

/**
 * Configurações do WhatsApp: o endereço de retorno de chamada (webhook) que a
 * Meta chama, o token da verificação e as mensagens que chegaram por ele.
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
  const ok = typeof params.ok === "string" ? params.ok : "";
  const erro = typeof params.erro === "string" ? params.erro : "";

  // O token é criado na primeira abertura, para o endereço já funcionar na Meta.
  ensureWhatsappVerifyToken();
  const token = whatsappVerifyToken();
  const messages = listWhatsappMessages(20);
  const total = whatsappMessageCount();

  // Origem pública da tela: atrás de proxy/túnel, o host interno não serve.
  const store = await headers();
  const host = store.get("x-forwarded-host") ?? store.get("host") ?? "127.0.0.1:3001";
  const local = host.startsWith("127.0.0.1") || host.startsWith("localhost");
  const proto = store.get("x-forwarded-proto") ?? (local ? "http" : "https");
  const callbackUrl = `${proto}://${host}${WHATSAPP_WEBHOOK_PATH}`;

  return (
    <>
      <PageHeader
        title="Configurações do WhatsApp"
        subtitle="Endereço de retorno de chamada (webhook) usado pela Meta para verificar o número e entregar as mensagens do WhatsApp no sistema."
      />

      {ok === "token" ? (
        <div className="alert-inline alert-inline-success">Token de verificação salvo.</div>
      ) : null}

      {erro === "token" ? (
        <div className="alert-inline alert-inline-error">
          O token precisa ter de 6 a 120 caracteres; nada foi alterado.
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
            <strong>URL de retorno de chamada</strong> e o token abaixo em{" "}
            <strong>Verificar token</strong>.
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
              Você pode trocar por outro texto e salvar o mesmo valor na Meta.
            </p>
          </div>
          <button type="submit" className={buttonPrimary}>
            <Icon name="check" className="h-4 w-4" />
            Salvar token
          </button>
        </form>
      </Card>

      <Card className="mt-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Mensagens recebidas</h2>
            <p className="mt-1 text-xs text-slate-500">
              As últimas {messages.length} de {total} {total === 1 ? "mensagem" : "mensagens"}{" "}
              entregues pela Meta neste endereço. O texto chega como dado, sem gerar chamado
              automaticamente.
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
                      Recebida em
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
                              ? "bg-sky-50 text-sky-700 ring-sky-200"
                              : "bg-slate-50 text-slate-700 ring-slate-200"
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
              <p className="text-sm font-semibold text-slate-700">Nenhuma mensagem recebida</p>
              <p className="mt-1 text-sm text-slate-500">
                Depois de verificar a URL e o token no painel da Meta, as mensagens do número
                conectado aparecem aqui.
              </p>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
