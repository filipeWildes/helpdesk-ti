import {
  disconnectMicrosoftAction,
  saveEmailCredentialsAction,
  saveMicrosoftConfigLabelAction,
} from "@/lib/actions";
import { emailCredentials } from "@/lib/email";
import { microsoftConnection } from "@/lib/microsoft";
import { isMicrosoftAutoSyncEnabled, microsoftConfigLabel } from "@/lib/settings";
import { formatDateTime } from "@/lib/types";
import { Icon } from "./icons";
import { ModalForm } from "./modal-form";
import { SecretInput } from "./email/secret-input";
import { buttonPrimary, buttonSecondary, inputClass, labelClass } from "./ui";

/**
 * Configuração da Microsoft, na ordem em que ela é usada: o nome da configuração
 * na lista, as credenciais do Microsoft Graph e a conta vinculada. O prompt das
 * análises das entradas e o tempo entre as análises ficam em Configurações de
 * e-mail. Cada bloco tem o próprio formulário.
 */
export async function MicrosoftConfigFields({
  adminId,
  canEditRedirect,
}: {
  adminId: number;
  canEditRedirect?: boolean;
}) {
  const credentials = emailCredentials();
  const autoSync = isMicrosoftAutoSyncEnabled();
  const label = microsoftConfigLabel();

  const badgeClass = (tone: "ok" | "pending") =>
    `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
      tone === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
    }`;

  return (
      <div className="space-y-6">
        <section>
          <h3 className="text-sm font-semibold text-slate-900">Nome da configuração</h3>
          <p className="mt-1 text-xs text-slate-500">
            É o nome desta configuração na lista de configurações de API.
          </p>

          <form
            action={saveMicrosoftConfigLabelAction}
            className="mt-3 flex flex-wrap items-end gap-2"
          >
            <div className="min-w-0 flex-1">
              <label className={labelClass} htmlFor="microsoft-config-label">
                Nome
              </label>
              <input
                id="microsoft-config-label"
                name="label"
                defaultValue={label}
                maxLength={60}
                placeholder="Ex.: API Microsoft"
                className={inputClass}
              />
            </div>
            <button type="submit" className={buttonSecondary}>
              <Icon name="check" className="h-4 w-4" />
              Salvar nome
            </button>
          </form>
        </section>

        <section className="border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Credenciais do Microsoft Graph
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Envio de servidor para servidor com as credenciais do aplicativo no Entra ID, sem
                login de usuário e sem SMTP. O aplicativo precisa da permissão{" "}
                <span className="font-mono text-xs">Mail.Send</span> (aplicativo) com consentimento
                do administrador.
              </p>
            </div>
            <span className={badgeClass(credentials.configured ? "ok" : "pending")}>
              {credentials.configured ? "Pronto para enviar" : "Configuração incompleta"}
            </span>
          </div>

          <dl className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
            <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
              <dt className="text-slate-500">Segredo do cliente</dt>
              <dd className="font-medium text-slate-800">
                {credentials.clientSecret ? "Salvo no banco local" : "Não configurado"}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
              <dt className="text-slate-500">Origem</dt>
              <dd className="font-medium text-slate-800">
                {credentials.source === "ambiente"
                  ? "Parte dos valores vem das variáveis de ambiente"
                  : credentials.source === "configuracao"
                    ? "Valores salvos nesta tela"
                    : "Nenhum valor configurado"}
              </dd>
            </div>
          </dl>

          <form action={saveEmailCredentialsAction} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="tenant_id">
                  ID do diretório (locatário)
                </label>
                <input
                  id="tenant_id"
                  name="tenant_id"
                  defaultValue={credentials.tenantId}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className={`${inputClass} font-mono text-xs`}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="client_id">
                  ID do aplicativo (cliente)
                </label>
                <input
                  id="client_id"
                  name="client_id"
                  defaultValue={credentials.clientId}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className={`${inputClass} font-mono text-xs`}
                />
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="client_secret">
                Valor do segredo do cliente
              </label>
              <SecretInput
                id="client_secret"
                name="client_secret"
                hasStoredValue={Boolean(credentials.clientSecret)}
                placeholder={
                  credentials.clientSecret
                    ? "Segredo já salvo — deixe em branco para manter"
                    : "Cole o valor do segredo"
                }
              />
              <p className="mt-1 text-xs text-slate-500">
                O segredo salvo fica só no servidor e não é exibido; preencha apenas para
                substituí-lo. O valor não é registrado no log.
              </p>
            </div>
            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button type="submit" className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar credenciais
              </button>
            </div>
          </form>
        </section>
      </div>
  );
}

/**
 * Conta Microsoft: conta vinculada, última verificação e desconectar. Fica na
 * tela de Administração → Configurações → I.A., fora do modal de configuração
 * da Microsoft.
 */
export async function MicrosoftAccountFields({ adminId }: { adminId: number }) {
  const connection = microsoftConnection(adminId);
  const credentials = emailCredentials();

  const badgeClass = (tone: "ok" | "pending") =>
    `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
      tone === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
    }`;

  return (
    <section>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Conta Microsoft</h3>
            <p className="mt-1 text-xs text-slate-500">
              A leitura usa a conta corporativa vinculada aqui e respeita as permissões dela. A
              senha da Microsoft não passa pelo sistema: a autorização acontece na própria
              Microsoft, em outra aba — esta tela continua aberta.
            </p>
          </div>
          <span className={badgeClass(connection.connected ? "ok" : "pending")}>
            {connection.connected ? "Vinculada" : "Não vinculada"}
          </span>
        </div>

        {connection.connected ? (
          <>
            <dl className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
              <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
                <dt className="text-slate-500">Conta</dt>
                <dd className="min-w-0 break-all text-right font-medium text-slate-800">
                  {connection.accountEmail || connection.accountName || "—"}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2 px-3 py-2">
                <dt className="text-slate-500">Última verificação</dt>
                <dd className="font-medium text-slate-800">
                  {formatDateTime(connection.lastSyncAt)}
                </dd>
              </div>
            </dl>

            {connection.lastError ? (
              <div className="alert-inline alert-inline-error mt-3">{connection.lastError}</div>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-2">
              <form action={disconnectMicrosoftAction}>
                <button type="submit" className={buttonSecondary}>
                  <Icon name="sair" className="h-4 w-4" />
                  Desconectar
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-500">
              {credentials.configured
                ? "O aplicativo no Entra ID já está configurado. Falta só autorizar a conta corporativa."
                : "Preencha as credenciais do Microsoft Graph acima para liberar a conexão."}
            </p>
            {credentials.configured ? (
              <a
                href="/api/microsoft/connect"
                target="_blank"
                rel="noopener noreferrer"
                className={buttonPrimary}
              >
                <Icon name="check" className="h-4 w-4" />
                Conectar conta Microsoft
              </a>
            ) : (
              <span
                aria-disabled="true"
                className={`${buttonPrimary} cursor-not-allowed opacity-60`}
              >
                <Icon name="check" className="h-4 w-4" />
                Conectar conta Microsoft
              </span>
            )}
          </div>
        )}
    </section>
  );
}
/**
 * A mesma configuração em modal, aberta pelo botão “Editar” da lista de
 * configurações de API. O modal devolve o usuário para a tela onde ele abriu.
 */
export async function MicrosoftConfigModal({
  adminId,
  canEditRedirect,
  label = "Configurar",
  variant = "secondary",
  iconOnly = false,
  triggerClassName,
}: {
  adminId: number;
  canEditRedirect?: boolean;
  label?: string;
  variant?: "primary" | "secondary" | "link";
  iconOnly?: boolean;
  triggerClassName?: string;
}) {
  return (
    <ModalForm
      label={label}
      title="Configuração da Microsoft"
      description="Nome da configuração e credenciais do Microsoft Graph."
      icon="editar"
      variant={variant}
      iconOnly={iconOnly}
      triggerClassName={triggerClassName}
      size="lg"
    >
      <MicrosoftConfigFields adminId={adminId} canEditRedirect={canEditRedirect} />
    </ModalForm>
  );
}
