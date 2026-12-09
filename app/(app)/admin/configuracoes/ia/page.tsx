import {
  addAiKeyAction,
  addMicrosoftConfigAction,
  removeMicrosoftConfigAction,
  setAiProvidersAction,
  setAiTriageAction,
} from "@/lib/actions";
import { isPrimaryAdmin, requireAdmin } from "@/lib/auth";
import {
  aiProviderStatus,
  aiTriageConfig,
  aiTriageConfigs,
} from "@/lib/ai-triage";
import { emailCredentials } from "@/lib/email";
import { microsoftConnection } from "@/lib/microsoft";
import {
  AI_PROVIDER_TIMEOUT_MAX,
  AI_PROVIDER_TIMEOUT_MIN,
  AI_PROVIDERS,
  AI_TASKS,
  activeAiApiKeyId,
  aiProviderPriority,
  aiProviderTimeouts,
  aiProviderLabel,
  isAiTriageEnabled,
  isMicrosoftConfigListed,
  listAiApiKeys,
  microsoftConfigLabel,
} from "@/lib/settings";
import { AiKeysList } from "@/components/ai-keys-list";
import { AiTimeoutInput } from "@/components/ai-timeout-input";
import { AiTestDialog } from "@/components/ai-test-dialog";
import { ConfirmAction } from "@/components/confirm-action";
import {
  MicrosoftAccountFields,
  MicrosoftConfigFields,
  MicrosoftConfigModal,
} from "@/components/microsoft-config-modal";
import { NewApiConfigModal } from "@/components/new-api-config-modal";
import { MicrosoftConnectionWatcher } from "@/components/microsoft-connection-watcher";
import {
  Card,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { ModalCancel } from "@/components/modal-form";

const OK_MESSAGES: Record<string, string> = {
  "chave-salva": "Chave da API adicionada à lista. Use “Testar análise por IA” para confirmar a conexão.",
  "chave-atualizada": "Chave da API atualizada.",
  "chave-removida": "Chave da API excluída.",
  "chave-ativa": "Chave em uso alterada. A triagem passa a usar a chave selecionada.",
  ativada: "Análise de chamados por IA ativada.",
  desativada: "Análise de chamados por IA desativada. A abertura segue pelas regras locais.",
  provedor: "Provedor de IA alterado. A análise dos chamados e das entradas passa a usar o escolhido.",
  instrucoes: "Instruções de análise das entradas de e-mail e Teams salvas.",
  credenciais: "Credenciais do Microsoft Graph salvas. Gere uma prévia para testar o envio.",
  intervalo: "Tempo de análise das entradas salvo.",
  "microsoft-redirect":
    "Endereço de retorno do login salvo. Cadastre exatamente este endereço em Autenticação no Entra ID.",
  "microsoft-conectada":
    "Conta Microsoft vinculada. A IA já pode ler os e-mails e chats 1:1 do Teams para abrir chamados.",
  "microsoft-desconectada":
    "Conta Microsoft desconectada. Os tokens guardados no servidor foram apagados.",
  "microsoft-sincronizacao": "Preferência de análise automática das entradas atualizada.",
  "config-microsoft": "Configuração da Microsoft adicionada à lista de configurações de API.",
  "microsoft-nome": "Nome da configuração da Microsoft salvo.",
  "config-microsoft-removida":
    "Configuração da Microsoft removida da lista. A conta, o prompt e as credenciais continuam guardados.",
  provedores: "Prioridade e tempo de espera das I.As de cada serviço salvos.",
};

export default async function AiSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : null;
  const erro = typeof params.erro === "string" ? params.erro : null;
  const motivo = typeof params.motivo === "string" ? params.motivo : "";

  const config = aiTriageConfig();
  const enabled = isAiTriageEnabled();
  const active = Boolean(config) && enabled;
  const keys = listAiApiKeys();
  const activeKeyId = activeAiApiKeyId();
  // Configuração da Microsoft: entra na lista de configurações de API e abre no modal
  // com a conta vinculada, o prompt das entradas e as credenciais do Graph.
  const microsoftListed = isMicrosoftConfigListed();
  const credentials = emailCredentials();
  const connection = microsoftConnection(admin.id);
  const microsoftReady = credentials.configured || connection.connected;
  const microsoftLabel = microsoftConfigLabel();
  // O remetente de reserva e o endereço de retorno só são alterados pelo
  // administrador primário.
  const canEditSender = isPrimaryAdmin(admin);
  const canEditRedirect = canEditSender;
  // O Copilot usa a conta Microsoft vinculada pelo administrador primário.
  // Uma prioridade de I.As por serviço: a primeira disponível analisa, a próxima
  // entra quando ela falha e as regras locais fecham a fila.
  const providerStatuses = AI_PROVIDERS.map((provider) => ({
    ...provider,
    ...aiProviderStatus(provider.value),
  }));
  const taskProviders = AI_TASKS.map((task) => {
    const priority = aiProviderPriority(task.value);
    const timeouts = aiProviderTimeouts(task.value);
    const configs = aiTriageConfigs(task.value);
    return {
      task,
      priority,
      timeouts,
      chainLabel: configs.length
        ? `${configs.map((config) => aiProviderLabel(config.provider)).join(" → ")} → regras locais`
        : "Regras locais (nenhuma I.A. disponível)",
    };
  });

  return (
    <>
      {/* A conta conectada em outra aba atualiza o selo e a configuração aqui. */}
      <MicrosoftConnectionWatcher connected={connection.connected} />

      <PageHeader
        title="I.A."
        subtitle="Análise dos chamados por inteligência artificial, aplicada a todos os usuários."
      />

      {ok && OK_MESSAGES[ok] ? (
        <div className="alert-inline alert-inline-success">{OK_MESSAGES[ok]}</div>
      ) : null}

      {erro === "chave-invalida" ? (
        <div className="alert-inline alert-inline-error">
          A chave informada é curta demais. Cole a chave completa do provedor e salve novamente.
        </div>
      ) : null}

      {erro === "instrucoes" ? (
        <div className="alert-inline alert-inline-error">
          As instruções precisam ter pelo menos 20 caracteres; nada foi alterado.
        </div>
      ) : null}

      {erro === "provedor" ? (
        <div className="alert-inline alert-inline-error">
          Provedor não reconhecido. Escolha Copilot, Gemini, OpenAI ou Anthropic.
        </div>
      ) : null}

      {erro === "tempo" ? (
        <div className="alert-inline alert-inline-error">
          O tempo de espera de cada I.A. precisa ser um número inteiro de 1 a 120 segundos; nada
          foi alterado.
        </div>
      ) : null}

      {erro === "chave-nao-encontrada" ? (
        <div className="alert-inline alert-inline-error">
          Esta chave não está mais na lista. Atualize a página e tente novamente.
        </div>
      ) : null}

      {erro === "microsoft-nome" ? (
        <div className="alert-inline alert-inline-error">
          O nome da configuração precisa ter pelo menos 2 caracteres; nada foi alterado.
        </div>
      ) : null}

      {erro === "intervalo" ? (
        <div className="alert-inline alert-inline-error">
          O tempo de análise precisa ser um número inteiro de 1 a 1.440 minutos.
        </div>
      ) : null}

      {erro === "microsoft-redirect" ? (
        <div className="alert-inline alert-inline-error">
          O endereço de retorno precisa começar com http:// ou https:// e terminar em
          /api/microsoft/callback.
        </div>
      ) : null}

      {erro === "microsoft-config" ? (
        <div className="alert-inline alert-inline-error">
          O administrador ainda precisa preencher o ID do diretório, o ID do aplicativo e o segredo
          na configuração da Microsoft abaixo (e cadastrar o endereço de retorno no Entra ID).
        </div>
      ) : null}

      {erro === "microsoft" ? (
        <div className="alert-inline alert-inline-error">
          {`Não foi possível concluir o login da Microsoft. ${motivo || "Tente conectar a conta de novo."}`}
        </div>
      ) : null}

      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <Card className="h-full p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold text-slate-900">Análise de chamados por IA</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Gera o título e enquadra categoria, criticidade, prioridade, fila e equipamento.
                Desativada, o sistema usa apenas as regras locais.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                active
                  ? "bg-emerald-50 text-emerald-700"
                  : enabled
                    ? "bg-amber-50 text-amber-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {active ? "Ativada" : enabled ? "Sem chave configurada" : "Desativada"}
            </span>
          </div>

          <dl className="mt-3 grid gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-slate-500">Situação</dt>
              <dd className="font-medium text-slate-800">
                {enabled ? "Ativada pelo administrador" : "Desativada pelo administrador"}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-slate-500">Provedor</dt>
              <dd className="font-medium text-slate-800">
                {config ? aiProviderLabel(config.provider) : "Nenhum provedor configurado"}
              </dd>
            </div>
          </dl>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="min-w-0 text-xs text-slate-500">
              A análise das entradas por IA está{" "}
              <span className="font-semibold text-slate-900">
                {enabled ? "ativada" : "desativada"}
              </span>
              . Desativada, a abertura dos chamados segue apenas pelas regras locais.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <AiTestDialog />
              <form action={setAiTriageAction}>
                <input type="hidden" name="enabled" value={enabled ? "0" : "1"} />
                <button type="submit" className={enabled ? buttonSecondary : buttonPrimary}>
                  <Icon name={enabled ? "fechar" : "check"} className="h-4 w-4" />
                  {enabled ? "Desativar análise por IA" : "Ativar análise por IA"}
                </button>
              </form>
            </div>
          </div>
        </Card>

        <Card className="h-full p-4">
          <MicrosoftAccountFields adminId={admin.id} />
        </Card>


        <Card className="p-4 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Configurações de API</h2>
              <p className="mt-1 text-xs text-slate-500">
                Chaves de API dos provedores e a configuração da Microsoft usada pelos chamados e
                pelas entradas de e-mail e Teams. A chave em uso alimenta a análise por IA; as
                demais ficam guardadas.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="min-w-0 text-xs text-slate-500">
                Cadastre outra chave de API ou uma configuração da Microsoft. A chave em uso
                alimenta a análise por IA; as demais ficam guardadas.
              </p>
              <NewApiConfigModal
                geminiForm={
                <form action={addAiKeyAction} className="space-y-3">
                  <div>
                    <label className={labelClass} htmlFor="new-key-label">
                      Nome
                    </label>
                    <input
                      id="new-key-label"
                      name="label"
                      maxLength={60}
                      placeholder="Ex.: Gemini principal"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="new-key-value">
                      Chave da API
                    </label>
                    <input
                      id="new-key-value"
                      name="api_key"
                      required
                      minLength={20}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="Cole a chave do provedor (ex.: sk-... ou AQ....)"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <ModalCancel />
                    <button type="submit" className={buttonPrimary}>
                      <Icon name="check" className="h-4 w-4" />
                      Cadastrar chave
                    </button>
                  </div>
                </form>
                }
                microsoftFields={
                  <MicrosoftConfigFields
                    adminId={admin.id}
                    canEditRedirect={canEditRedirect}
                  />
                }
                microsoftSubmit={
                  <form
                    action={addMicrosoftConfigAction}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4"
                  >
                    <p className="min-w-0 text-xs text-slate-500">
                      Salve as credenciais do Graph no bloco acima e depois cadastre a chave: ela
                      entra na lista junto das chaves do Gemini.
                    </p>
                    <button type="submit" className={buttonPrimary}>
                      <Icon name="check" className="h-4 w-4" />
                      Cadastrar chave
                    </button>
                  </form>
                }
              />
            </div>

            <AiKeysList
              microsoftRow={
                microsoftListed ? (
                  <tr className="align-middle hover:bg-slate-50">
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="nome" className="px-5 py-3">
                      <p className="flex flex-wrap items-center gap-2 font-medium text-slate-800">
                        {microsoftLabel}
                      </p>
                    </td>
                    <td data-column="chave" className="max-w-[18rem] px-3 py-3">
                      <p className="text-xs text-slate-600">
                        Microsoft Graph, conta Microsoft e prompt das entradas
                      </p>
                    </td>
                    <td data-column="situacao" className="whitespace-nowrap px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          microsoftReady
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {microsoftReady ? "Configurada" : "Incompleta"}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-2">
                      <div className="flex flex-row flex-nowrap items-center justify-end gap-1.5">
                        <MicrosoftConfigModal
                          adminId={admin.id}
                          canEditRedirect={canEditRedirect}
                          label="Editar"
                          variant="link"
                          iconOnly
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        />
                        <ConfirmAction
                          action={removeMicrosoftConfigAction}
                          fields={{}}
                          title="Remover da lista"
                          description="API Microsoft"
                          label="Excluir"
                          confirmLabel="Remover da lista"
                          icon="excluir"
                          iconOnly
                          variant="link"
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                          warning="A conta vinculada, o prompt das análises das entradas e as credenciais do Graph continuam guardados; a configuração só sai da lista."
                        />
                      </div>
                    </td>
                  </tr>
                ) : null
              }
              keys={keys.map((key) => ({
                id: key.id,
                label: key.label,
                // Só a versão mascarada vai para o navegador; o valor completo
                // permanece no servidor.
                key:
                  key.key.length > 8
                    ? `${key.key.slice(0, 4)}••••${key.key.slice(-4)}`
                    : "••••",
                active: key.id === activeKeyId,
              }))}
            />
            <p className="mt-3 text-xs text-slate-500">
              O provedor é identificado pelo formato da chave:{" "}
              <code className="font-mono">sk-ant-…</code> Anthropic,{" "}
              <code className="font-mono">AIza…</code> ou <code className="font-mono">AQ.…</code>{" "}
              Google Gemini e as demais chaves usam OpenAI (ou o gateway indicado em{" "}
              <code className="font-mono">AI_BASE_URL</code>).
            </p>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <div>
            <h2 className="font-semibold text-slate-900">Análise por I.A.</h2>
            <p className="mt-1 text-xs text-slate-500">
              Prioridade das I.As em cada serviço. A primeira disponível analisa; se ela falhar, a
              seguinte assume e, no fim, as regras locais fazem a análise sem IA.
            </p>
          </div>

          <form action={setAiProvidersAction} className="mt-4 space-y-3">
            {taskProviders.map(({ task, priority, timeouts, chainLabel }) => (
              <div key={task.value} className="rounded-lg border border-slate-200 px-3 py-3">
                <p className="text-sm font-semibold text-slate-800">{task.label}</p>
                <p className="mt-0.5 text-xs text-slate-500">{task.note}</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {[0, 1, 2].map((index) => (
                    <div key={index} data-ai-option className="block">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {index + 1}ª opção
                      </span>
                      <select
                        name={`provider_${index + 1}_${task.value}`}
                        defaultValue={priority[index] ?? ""}
                        aria-label={`${index + 1}ª opção de ${task.label}`}
                        className={`${inputClass} mt-1 py-1.5 text-xs`}
                      >
                        <option value="">
                          {index === 0 ? "Automático (chave em uso)" : "Nenhuma"}
                        </option>
                        {providerStatuses.map((provider) => (
                          <option key={provider.value} value={provider.value}>
                            {provider.label}
                            {provider.ready ? "" : " — indisponível"}
                          </option>
                        ))}
                      </select>
                      <span className="mt-1 flex items-center gap-1.5">
                        <AiTimeoutInput
                          name={`timeout_${index + 1}_${task.value}`}
                          defaultValue={timeouts[index]}
                          min={AI_PROVIDER_TIMEOUT_MIN}
                          max={AI_PROVIDER_TIMEOUT_MAX}
                          label={`Tempo de espera da ${index + 1}ª opção de ${task.label}`}
                          disabledInitially={index > 0 && !priority[index]}
                          disableWhenEmpty={index > 0}
                        />
                        <span className="shrink-0 text-[11px] text-slate-500">segundos</span>
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Tempo de espera de cada I.A. antes de passar para a próxima (padrão: 30
                  segundos).
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Ordem efetiva agora:{" "}
                  <span className="font-medium text-slate-800">{chainLabel}</span>
                </p>
              </div>
            ))}
            <div className="flex justify-end">
              <button type="submit" className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar prioridades
              </button>
            </div>
          </form>
          <p className="mt-2 text-xs text-slate-500">
            A primeira opção vazia deixa o serviço em “Automático”, usando a chave em uso. A
            prioridade vale para as próximas análises; os chamados já abertos não mudam.
          </p>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">Legenda: qual I.A. analisa qual serviço</h2>
          <p className="mt-1 text-xs text-slate-500">
            Todas as I.As abaixo atendem os três serviços. O que muda é o que cada uma precisa ter
            pronto para responder — e, sem nenhuma disponível, as regras locais assumem.
          </p>
          <div className="table-scroll mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2">I.A.</th>
                  <th className="px-3 py-2">Chamados</th>
                  <th className="px-3 py-2">E-mails</th>
                  <th className="px-3 py-2">Chats do Teams</th>
                  <th className="px-3 py-2">O que precisa estar pronto</th>
                  <th className="px-3 py-2">Situação agora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {providerStatuses.map((provider) => (
                  <tr key={provider.value} className="align-top">
                    <td className="px-3 py-2 font-medium text-slate-800">{provider.label}</td>
                    <td className="px-3 py-2 text-emerald-700">Sim</td>
                    <td className="px-3 py-2 text-emerald-700">Sim</td>
                    <td className="px-3 py-2 text-emerald-700">Sim</td>
                    <td className="px-3 py-2 text-xs">{provider.note}</td>
                    <td className="px-3 py-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                          provider.ready
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {provider.ready ? "Disponível" : "Indisponível"}
                      </span>
                      <span className="mt-1 block text-slate-500">{provider.reason}</span>
                    </td>
                  </tr>
                ))}
                <tr className="align-top">
                  <td className="px-3 py-2 font-medium text-slate-800">
                    Regras locais (sem IA)
                  </td>
                  <td className="px-3 py-2 text-emerald-700">Sim</td>
                  <td className="px-3 py-2 text-emerald-700">Sim</td>
                  <td className="px-3 py-2 text-emerald-700">Sim</td>
                  <td className="px-3 py-2 text-xs">
                    Palavras-chave do próprio sistema; o texto não sai do servidor.
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      Sempre disponível
                    </span>
                    <span className="mt-1 block text-slate-500">
                      Entra como base e como último recurso.
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Copilot usa a conta Microsoft do administrador primário, sem chave. Gemini, OpenAI e
            Anthropic usam a chave salva na lista de configurações de API ou a variável de ambiente
            do provedor. A ordem escolhida acima é tentada de cima para baixo em cada análise.
          </p>
        </Card>


        <Card className="p-4 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">Triagem sem IA</h2>
          <p className="mt-1 text-xs text-slate-500">
            Todos os chamados continuam sendo classificados pelas regras locais, que não enviam o
            texto para fora do servidor. A IA é apenas um refinamento e pode ser ligada ou desligada
            a qualquer momento.
          </p>
        </Card>
      </div>
    </>
  );
}
