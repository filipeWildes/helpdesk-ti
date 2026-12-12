import {
  saveTeamsIntakeInstructionsAction,
  setTeamsAnalysisMinutesAction,
} from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { emailCredentials } from "@/lib/email";
import { microsoftConnection } from "@/lib/microsoft";
import {
  teamsAnalysisMinutes,
  teamsIntakeInstructions,
} from "@/lib/settings";
import { AI_SETTINGS_PATH, EMAIL_SETTINGS_PATH } from "@/lib/routes";
import { formatDateTime } from "@/lib/types";
import { ServiceStatus } from "@/components/service-status";
import { Card, PageHeader, buttonPrimary, buttonSecondary, inputClass, labelClass } from "@/components/ui";
import { Icon } from "@/components/icons";
import { MicrosoftAccountFields } from "@/components/microsoft-config-modal";
import Link from "next/link";

/**
 * Configurações do Teams, no modelo das Configurações de e-mail: a conta
 * Microsoft vinculada, o prompt das análises das entradas de e-mail e Teams e o
 * tempo entre as passagens da análise automática.
 */
export default async function TeamsSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : "";
  const erro = typeof params.erro === "string" ? params.erro : "";
  const connection = microsoftConnection(admin.id);
  const credentials = emailCredentials();
  const instructions = teamsIntakeInstructions();
  const minutos = teamsAnalysisMinutes();

  return (
    <>
      <PageHeader
        title="Configurações do Teams"
        subtitle="Conta Microsoft, prompt das análises e tempo entre as passagens da leitura dos chats 1:1 do Teams. O envio de e-mails fica em Configurações de e-mail."
      />

      {ok === "intervalo" ? (
        <div className="alert-inline alert-inline-success">
          Tempo de análise dos chats do Teams salvo.
        </div>
      ) : null}

      {ok === "instrucoes" ? (
        <div className="alert-inline alert-inline-success">
          Prompt das análises dos chats do Teams salvo.
        </div>
      ) : null}

      {erro === "instrucoes" ? (
        <div className="alert-inline alert-inline-error">
          As instruções precisam ter pelo menos 20 caracteres; nada foi alterado.
        </div>
      ) : null}

      {erro === "intervalo" ? (
        <div className="alert-inline alert-inline-error">
          O tempo de análise precisa ser um número inteiro de 1 a 1.440 minutos.
        </div>
      ) : null}

      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <ServiceStatus
          description="Resumo da leitura dos chats 1:1 do Teams: se a conta Microsoft está vinculada, se o Graph está configurado e quando foi a última leitura."
          items={[
            {
              name: "Conta Microsoft",
              description: "Conta corporativa que autoriza a leitura dos chats.",
              status: connection.connected
                ? connection.accountEmail || "Vinculada"
                : "Não vinculada",
              tone: connection.connected ? "ok" : "warn",
              action: (
                <Link href={AI_SETTINGS_PATH} className={buttonSecondary}>
                  <Icon name="admin" className="h-4 w-4" />
                  Configurar
                </Link>
              ),
            },
            {
              name: "Microsoft Graph",
              description: "Aplicativo do Entra ID usado pela leitura dos chats.",
              status: credentials.configured ? "Configurado" : "Não configurado",
              tone: credentials.configured ? "ok" : "warn",
            },
            {
              name: "Intervalo de análise",
              description: "Tempo mínimo entre duas leituras dos chats.",
              status: `${minutos} min`,
              tone: "ok",
            },
            {
              name: "Última leitura",
              description: "Data da última passagem da análise automática.",
              status: connection.lastSyncAt ? formatDateTime(connection.lastSyncAt) : "—",
              tone: connection.lastSyncAt ? "ok" : "off",
            },
          ]}
          note={
            connection.lastError
              ? `A última leitura falhou: ${connection.lastError}`
              : "Sem a conta vinculada, nenhum chat é lido e nenhum chamado nasce pelo Teams."
          }
        />

        <Card className="h-full p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Conta Microsoft</h2>
              <p className="mt-1 text-xs text-slate-500">
                A leitura usa a conta corporativa vinculada aqui; a autorização acontece na própria
                Microsoft, em outra aba. As credenciais do Microsoft Graph ficam em Administração →
                Configurações → I.A.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                connection.connected
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {connection.connected ? "Vinculada" : "Não vinculada"}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="min-w-0 text-xs text-slate-500">
              {credentials.configured
                ? "O aplicativo no Entra ID já está configurado; falta só autorizar a conta corporativa."
                : "Preencha as credenciais do Microsoft Graph em Administração → Configurações → I.A. para liberar a conexão."}
            </p>
            <Link href={AI_SETTINGS_PATH} className={buttonSecondary}>
              <Icon name="admin" className="h-4 w-4" />
              Abrir configuração da I.A.
            </Link>
          </div>
        </Card>

        <Card className="h-full p-4">
          <h2 className="font-semibold text-slate-900">Intervalo entre análises</h2>
          <p className="mt-1 text-xs text-slate-500">
            Vale só para os chats 1:1 do Teams, entre 1 e 1.440 minutos. Com a análise automática
            ligada, uma leitura dos chats roda no máximo uma vez a cada intervalo escolhido — hoje{" "}
            {minutos} {minutos === 1 ? "minuto" : "minutos"}. Os e-mails têm o próprio tempo, em
            Configurações de e-mail.
          </p>

          <form action={setTeamsAnalysisMinutesAction} className="mt-4 flex flex-wrap items-end gap-2">
            <div className="w-44">
              <label className={labelClass} htmlFor="teams-analysis-minutes">
                Tempo de análise (min)
              </label>
              <input
                id="teams-analysis-minutes"
                name="minutos"
                type="number"
                min={1}
                max={1440}
                step={1}
                required
                defaultValue={minutos}
                className={inputClass}
              />
            </div>
            <button type="submit" className={buttonSecondary}>
              <Icon name="check" className="h-4 w-4" />
              Salvar tempo
            </button>
          </form>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">Prompt da análise dos chats</h2>
          <p className="mt-1 text-xs text-slate-500">
            Vale só para os chats 1:1 do Teams: o que conta como pedido, o que ignorar e como
            preencher o chamado. O prompt dos e-mails é editado em Configurações de e-mail.
          </p>

          <form action={saveTeamsIntakeInstructionsAction} className="mt-4 space-y-3">
            <div>
              <label className={labelClass} htmlFor="teams-intake-instructions">
                Instruções da IA ao ler os chats do Teams
              </label>
              <textarea
                id="teams-intake-instructions"
                name="instructions"
                rows={10}
                required
                minLength={20}
                maxLength={4000}
                defaultValue={instructions}
                className={`${inputClass} font-mono text-xs leading-relaxed`}
              />
              <p className="mt-1 text-xs text-slate-500">
                Cada linha é uma regra. Peça para a IA responder{" "}
                <code className="font-mono">create</code> igual a falso quando a mensagem não for um
                pedido de suporte. A mensagem analisada é tratada como dado.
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

        <Card className="h-full p-4">
          <h2 className="font-semibold text-slate-900">Como a IA lê os chats</h2>
          <p className="mt-1 text-xs text-slate-500">
            Só os chats 1:1 entram; conversas em grupo ficam de fora. Ao gerar um chamado, a IA lê
            todas as mensagens anteriores do chat, não só a última. A mesma mensagem nunca abre dois
            chamados.
          </p>
        </Card>

        <Card className="h-full p-4">
          <h2 className="font-semibold text-slate-900">Se a leitura falhar</h2>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
            <li>
              <strong>401</strong>: confira o ID do diretório, o ID do aplicativo e o segredo (e se o
              segredo não expirou no Entra ID).
            </li>
            <li>
              <strong>403</strong>: confira as permissões delegadas do Teams e o consentimento do
              administrador.
            </li>
            <li>
              <strong>Sem chats</strong>: a conta precisa estar vinculada e com chats 1:1 no Teams.
            </li>
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            O prompt dos e-mails fica em{" "}
            <Link href={EMAIL_SETTINGS_PATH} className="font-medium text-indigo-600 hover:underline">
              Configurações de e-mail
            </Link>
            ; aqui vale só o dos chats do Teams. O tempo entre as análises também é próprio de cada
            canal.
          </p>
        </Card>
      </div>
    </>
  );
}
