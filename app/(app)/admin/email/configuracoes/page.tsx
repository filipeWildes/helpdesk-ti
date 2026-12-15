import {
  addEmailRecipientAction,
  createEmailTypeAction,
  deleteEmailRecipientAction,
  deleteEmailTypeAction,
  saveEmailOutgoingInstructionsAction,
  saveEmailSenderAction,
  saveMicrosoftIntakeInstructionsAction,
  setMicrosoftAnalysisMinutesAction,
  saveEmailTemplateAction,
} from "@/lib/actions";
import { isPrimaryAdmin, requireAdmin } from "@/lib/auth";
import { checkGraphCredentials } from "@/lib/email-graph";
import {
  EMAIL_RECIPIENT_KINDS,
  EMAIL_TEMPLATE_TOKENS,
  emailCredentials,
  listEmailTypeRecipients,
  listEmailTypes,
} from "@/lib/email";
import {
  emailOutgoingInstructions,
  microsoftAnalysisMinutes,
  microsoftIntakeInstructions,
} from "@/lib/settings";
import { Icon } from "@/components/icons";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import {
  Card,
  EmptyState,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { EmailBodyEditor } from "@/components/email/rich-editor";
import { CollapsibleNote } from "@/components/collapsible-note";
import { PromptHistory } from "@/components/prompt-history";
import { ServiceStatus } from "@/components/service-status";

const OK_MESSAGES: Record<string, string> = {
  "modelo-criado": "Modelo de e-mail cadastrado. Ajuste o texto e cadastre os destinatários dentro dele.",
  "modelo-excluido": "Modelo de e-mail excluído com os destinatários dele.",
  modelo: "Modelo de assunto e corpo salvo com a formatação, imagens e tabelas.",
  destinatario: "Destinatário adicionado ao modelo.",
  "destinatario-atualizado": "Destinatário atualizado.",
  "destinatario-removido": "Destinatário removido do modelo.",
  remetente:
    "E-mail remetente salvo. O administrador primário envia por este endereço; os demais usam o e-mail do próprio cadastro.",
  instrucoes:
    "Prompt da análise dos e-mails salvo. A IA passa a usá-lo ao ler os e-mails.",
  "instrucoes-saida":
    "Prompt da análise das saídas de e-mail salvo. A IA passa a usá-lo ao ler a caixa de saída e ao escrever os e-mails.",
  intervalo: "Intervalo entre análises salvo. Com a análise automática ligada, uma verificação roda no máximo uma vez a cada intervalo.",
};

const ERROR_MESSAGES: Record<string, string> = {
  modelo: "O assunto é obrigatório e o corpo precisa ter pelo menos 10 caracteres.",
  "modelo-rotulo": "Informe um nome com pelo menos 2 caracteres para o modelo.",
  "modelo-slug": "A variável do modelo precisa ter pelo menos 2 caracteres (letras, números ou _).",
  "modelo-duplicado": "Já existe um modelo com essa variável. Escolha outra.",
  "modelo-assunto": "Informe o assunto do novo modelo.",
  "modelo-corpo": "O corpo do novo modelo precisa ter pelo menos 10 caracteres.",
  "modelo-em-uso":
    "Este modelo já foi usado em um e-mail gerado e não pode ser excluído, para o histórico ser preservado.",
  "modelo-nao-encontrado": "Este modelo não existe mais. Atualize a página e tente novamente.",
  "destinatario-tipo": "O modelo não foi encontrado. Atualize a página e tente novamente.",
  "destinatario-invalido": "Informe um endereço de e-mail válido.",
  "destinatario-duplicado": "Este endereço já está na lista de destinatários deste modelo.",
  "destinatario-nao-encontrado":
    "Este destinatário não está mais na lista. Atualize a página e tente novamente.",
  remetente: "Informe um e-mail remetente válido (com @ e domínio).",
  "remetente-permissao": "Somente o administrador primário altera o e-mail remetente.",
  "remetente-graph":
    "As credenciais do Microsoft Graph precisam estar cadastradas e funcionando para alterar o e-mail remetente. Ajuste-as em Administração → Configurações → I.A. e tente de novo.",
  instrucoes: "As instruções precisam ter pelo menos 20 caracteres; nada foi alterado.",
  "instrucoes-saida": "As instruções precisam ter pelo menos 20 caracteres; nada foi alterado.",
  intervalo: "O tempo de análise precisa ser um número inteiro de 1 a 1.440 minutos.",
};

/**
 * Configurações do módulo E-mail no mesmo padrão de Configurações → I.A.: o resumo
 * fica na tela e a lista do quadro. Cada modelo tem assunto, corpo e os próprios
 * destinatários (Para e Cc), cadastrados dentro do modal do modelo.
 */
export default async function EmailSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : "";
  const erro = typeof params.erro === "string" ? params.erro : "";
  // O e-mail remetente só é habilitado com as credenciais do Graph
  // cadastradas e autenticando (tenant, aplicativo e segredo aceitos pelo login).
  const credentials = emailCredentials();
  const canEditSender = isPrimaryAdmin(admin);
  const graph = credentials.configured
    ? await checkGraphCredentials()
    : { ok: false, error: "Credenciais do Microsoft Graph não cadastradas." };
  const senderEditable = canEditSender && graph.ok;
  // Prompt da IA ao ler os e-mails (entradas); o dos chats do Teams fica em
  // Configurações do Teams. O das saídas é o texto usado ao escrever os e-mails.
  const instructions = microsoftIntakeInstructions();
  const outgoingInstructions = emailOutgoingInstructions();
  // Intervalo entre as passagens da análise automática (saiu do modal da Microsoft).
  const minutos = microsoftAnalysisMinutes();

  const types = listEmailTypes(true);

  return (
    <>
      <PageHeader
        title="Configurações de e-mail"
        subtitle="Modelos de assunto, corpo e destinatários, com o prompt das análises e o tempo entre as passagens. O envio é feito pelo Microsoft 365; a configuração da Microsoft (nome, conta e credenciais) fica em Administração → Configurações → I.A., e a do Teams em Configurações do Teams."
      />

      {ok && OK_MESSAGES[ok] ? (
        <div className="alert-inline alert-inline-success">{OK_MESSAGES[ok]}</div>
      ) : null}

      {erro && ERROR_MESSAGES[erro] ? (
        <div className="alert-inline alert-inline-error">{ERROR_MESSAGES[erro]}</div>
      ) : null}

      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <ServiceStatus
          description="Resumo do envio de e-mails: se o Microsoft Graph autentica com as credenciais salvas."
          items={[
            {
              name: "Microsoft Graph",
              description: "Login e permissões usados para ler as caixas e enviar e-mails.",
              status: graph.ok
                ? "Autenticando"
                : credentials.configured
                  ? "Não autenticou"
                  : "Sem credenciais",
              tone: graph.ok ? "ok" : credentials.configured ? "error" : "warn",
            },
          ]}
          note={
            credentials.configured
              ? graph.ok
                ? "Como este status é verificado: ao abrir esta tela, o sistema pede um token de acesso ao Microsoft Graph com o ID do diretório, o ID do aplicativo e o segredo salvos em Administração → Configurações → I.A. Quando o token volta, o status fica “Autenticando”. O resultado é guardado por 5 minutos; salvar as credenciais de novo descarta o resultado e a próxima abertura verifica outra vez."
                : `Como este status é verificado: ao abrir esta tela, o sistema pede um token de acesso ao Microsoft Graph com as credenciais salvas em Administração → Configurações → I.A. A recusa foi: ${graph.error || "motivo não informado"}. O resultado é guardado por 5 minutos.`
              : "Este status é verificado pelo login no Microsoft Graph. Sem credenciais salvas, não há o que verificar: cadastre-as em Administração → Configurações → I.A. Sem o Graph autenticando, o envio de e-mails fica bloqueado."
          }
        />

        <Card className="h-full p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">E-mail remetente</h2>
              <CollapsibleNote>
                O administrador primário envia por este endereço e é o único que pode alterá-lo.
                Os demais administradores não editam o campo e enviam com o e-mail do próprio
                cadastro (o seu é{" "}
                <span className="font-medium">{admin.email || "não informado"}</span>). Conta
                sem e-mail no cadastro não envia: este endereço não é usado como reserva.
              </CollapsibleNote>
            </div>
          </div>

          <form action={saveEmailSenderAction} className="mt-4 space-y-3">
            <div>
              <label className={labelClass} htmlFor="email-sender">
                E-mail remetente
              </label>
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1 basis-64">
                  {senderEditable ? (
                    <input
                      id="email-sender"
                      name="sender"
                      type="email"
                      required
                      defaultValue={credentials.sender}
                      placeholder="ti@empresa.br"
                      className={inputClass}
                    />
                  ) : (
                    <input
                      id="email-sender"
                      type="email"
                      disabled
                      defaultValue={credentials.sender}
                      placeholder="Não configurado"
                      className={`${inputClass} cursor-not-allowed bg-slate-50 text-slate-500`}
                    />
                  )}
                </div>
                {senderEditable ? (
                  <button type="submit" className={buttonPrimary}>
                    <Icon name="check" className="h-4 w-4" />
                    Salvar
                  </button>
                ) : null}
              </div>
              {graph.ok ? null : (
                <p className="mt-1 text-xs font-medium text-amber-700">
                  A opção fica habilitada quando as credenciais do Microsoft Graph estiverem
                  cadastradas e funcionando em Administração → Configurações → I.A.{" "}
                  {credentials.configured ? graph.error : ""}
                </p>
              )}
              {canEditSender ? null : (
                <p className="mt-1 text-xs text-slate-500">
                  Somente o administrador primário altera o e-mail remetente.
                </p>
              )}
            </div>
          </form>
        </Card>

        <Card className="h-full p-4">
          <h2 className="font-bold text-slate-900">Intervalo entre análises</h2>
          <CollapsibleNote>
            Vale só para os e-mails da caixa de entrada, entre 1 e 1.440 minutos. Com a análise
            automática ligada, uma leitura roda no máximo uma vez a cada intervalo escolhido — hoje{" "}
            {minutos} {minutos === 1 ? "minuto" : "minutos"}. Os chats do Teams têm o próprio tempo,
            em Configurações do Teams.
          </CollapsibleNote>

          <form
            action={setMicrosoftAnalysisMinutesAction}
            className="mt-4 flex flex-wrap items-end gap-2"
          >
            <div className="w-44">
              <label className={labelClass} htmlFor="microsoft-analysis-minutes">
                Tempo de análise (min)
              </label>
              <input
                id="microsoft-analysis-minutes"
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
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900">Modelos de e-mail</h2>
              <CollapsibleNote>
                Cada modelo tem o próprio assunto, corpo e lista de destinatários. A IA reescreve o
                modelo com os dados da requisição, sem tocar na assinatura cadastrada; formatação,
                imagens e tabelas coladas são preservadas.
              </CollapsibleNote>
            </div>
            <ModalForm
              label="Novo"
              title="Novo modelo de e-mail"
              description="Cadastre o nome, o assunto e o corpo. Depois, no próprio modelo, entram os destinatários e as cópias."
              icon="novo"
              size="lg"
            >
              <form action={createEmailTypeAction} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass} htmlFor="novo-modelo-label">
                      Nome do modelo
                    </label>
                    <input
                      id="novo-modelo-label"
                      name="label"
                      required
                      maxLength={80}
                      placeholder="Ex.: Solicitação de compra"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="novo-modelo-slug">
                      Variável (opcional)
                    </label>
                    <input
                      id="novo-modelo-slug"
                      name="slug"
                      maxLength={60}
                      placeholder="solicitacao_compra"
                      className={`${inputClass} font-mono text-xs`}
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Em branco, a variável é criada a partir do nome.
                    </p>
                  </div>
                </div>
                <div>
                  <label className={labelClass} htmlFor="novo-modelo-descricao">
                    Descrição
                  </label>
                  <input
                    id="novo-modelo-descricao"
                    name="description"
                    maxLength={200}
                    placeholder="Para que serve este modelo"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="novo-modelo-assunto">
                    Assunto do e-mail
                  </label>
                  <input
                    id="novo-modelo-assunto"
                    name="subject_template"
                    required
                    maxLength={200}
                    defaultValue="{{tipo}} · {{area}}"
                    className={inputClass}
                  />
                </div>
                <EmailBodyEditor
                  id="novo-modelo-corpo"
                  name="body_template"
                  label="Modelo do corpo do e-mail"
                  defaultValue={
                    "<p>Prezados,</p><p>Solicitamos a reposição dos materiais abaixo:</p><p>{{itens}}</p><p>Necessidade: {{prazo}}</p><p>Atenciosamente,</p><p>{{remetente}}</p>"
                  }
                />
                <div className="flex flex-wrap gap-1.5">
                  {EMAIL_TEMPLATE_TOKENS.map((token) => (
                    <span
                      key={token.token}
                      title={token.label}
                      className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600"
                    >
                      {token.token}
                    </span>
                  ))}
                </div>
                <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                  <ModalCancel />
                  <button type="submit" className={buttonPrimary}>
                    <Icon name="check" className="h-4 w-4" />
                    Cadastrar modelo
                  </button>
                </div>
              </form>
            </ModalForm>
          </div>

          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
            {types.length ? (
              <div className="table-scroll max-h-[32rem] overflow-auto">
                <table
                  data-columns-table
                  className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
                >
                  <thead className="sticky top-0 z-10 bg-white">
                    <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">
                        Nº
                      </th>
                      <th className="px-5 py-3">Modelo</th>
                      <th className="px-3 py-3">Assunto</th>
                      <th className="px-3 py-3 text-center">Para / Cc</th>
                      <th data-column="acoes" className="w-28 px-5 py-3 text-right">
                        Ações
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {types.map((type) => {
                      const typeRecipients = listEmailTypeRecipients(type.id);
                      const to = typeRecipients.filter((recipient) => recipient.kind !== "cc");
                      const cc = typeRecipients.filter((recipient) => recipient.kind === "cc");
                      return (
                        <tr key={type.id} className="align-middle hover:bg-slate-50">
                          <td
                            data-column="numero"
                            data-row-number
                            className="px-3 py-2 text-center text-xs text-slate-500 tabular-nums"
                          />
                          <td className="px-5 py-2">
                            <p className="font-medium text-slate-800">{type.label}</p>
                            <p className="text-xs text-slate-500">
                              {type.active ? "Ativo" : "Inativo"} · variável {type.slug}
                            </p>
                          </td>
                          <td className="max-w-[22rem] px-3 py-2 font-mono text-xs text-slate-600">
                            <span className="block truncate" title={type.subject_template}>
                              {type.subject_template || "—"}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-center text-xs text-slate-600">
                            <span className="inline-flex h-7 min-w-20 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-slate-50 px-2 font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                              {to.length}
                              {cc.length ? (
                                <span className="font-normal text-slate-500">/ {cc.length}</span>
                              ) : null}
                            </span>
                          </td>
                          <td data-column="acoes" className="px-5 py-2">
                            <div className="flex flex-row flex-nowrap items-center justify-end gap-1.5">
                              <ModalForm
                                label="Editar modelo"
                                title={`Modelo · ${type.label}`}
                                description="Assunto, corpo, destinatários e cópias usados pela IA e pelo envio."
                                icon="editar"
                                variant="link"
                                iconOnly
                                size="lg"
                                triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                              >
                                <form action={saveEmailTemplateAction} className="space-y-3">
                                  <input type="hidden" name="type_id" value={type.id} />
                                  <div>
                                    <label className={labelClass} htmlFor={`subject-${type.id}`}>
                                      Assunto do e-mail
                                    </label>
                                    <input
                                      id={`subject-${type.id}`}
                                      name="subject_template"
                                      required
                                      maxLength={200}
                                      defaultValue={type.subject_template}
                                      className={inputClass}
                                    />
                                  </div>
                                  <EmailBodyEditor
                                    id={`body-${type.id}`}
                                    name="body_template"
                                    label="Modelo do corpo do e-mail"
                                    defaultValue={
                                      /<[a-z][\s\S]*>/i.test(type.body_template)
                                        ? type.body_template
                                        : type.body_template
                                            .split(/\r?\n/)
                                            .map((line) => (line.trim() ? `<p>${line.trim()}</p>` : ""))
                                            .join("")
                                    }
                                  />
                                  <div className="flex flex-wrap gap-1.5">
                                                                          {EMAIL_TEMPLATE_TOKENS.map((token) => (
                                        <span
                                          key={token.token}
                                          title={token.label}
                                          className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600"
                                        >
                                          {token.token}
                                        </span>
                                      ))}
                                    </div>
                                  <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                                    <ModalCancel />
                                    <button type="submit" className={buttonPrimary}>
                                      <Icon name="check" className="h-4 w-4" />
                                      Salvar modelo
                                    </button>
                                  </div>
                                </form>

                                <div className="mt-5 border-t border-slate-200 pt-4">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-sm font-bold text-slate-900">
                                      Destinatários e cópias deste modelo
                                    </h3>
                                    <span className="text-xs text-slate-500">
                                      {to.length} para · {cc.length} em cópia
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs text-slate-500">
                                    “Para” recebe direto; “Cc” recebe em cópia. A prévia permite
                                    desmarcar quem não deve receber.
                                  </p>

                                  {typeRecipients.length ? (
                                    <ul className="mt-2 space-y-1">
                                      {typeRecipients.map((recipient) => (
                                        <li
                                          key={recipient.id}
                                          className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                                        >
                                          <span className="min-w-0 flex-1">
                                            <span className="block truncate font-medium text-slate-800">
                                              {recipient.name || recipient.address}
                                            </span>
                                            <span className="block truncate text-slate-500">
                                              {recipient.address}
                                            </span>
                                          </span>
                                          <span
                                            className={`inline-flex min-w-16 shrink-0 items-center justify-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                              recipient.kind === "cc"
                                                ? "bg-slate-100 text-slate-600"
                                                : "bg-indigo-50 text-indigo-700"
                                            }`}
                                          >
                                            {recipient.kind === "cc" ? "Cc" : "Para"}
                                          </span>
                                          <form action={deleteEmailRecipientAction}>
                                            <input type="hidden" name="id" value={recipient.id} />
                                            <button
                                              type="submit"
                                              title="Remover destinatário"
                                              aria-label="Remover destinatário"
                                              className="grid h-7 w-7 place-items-center rounded-md border border-rose-200 bg-rose-50 text-rose-700 transition hover:border-rose-300 hover:bg-rose-100"
                                            >
                                              <Icon name="excluir" className="h-3.5 w-3.5" />
                                            </button>
                                          </form>
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="mt-2 rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-500">
                                      Nenhum destinatário neste modelo. Sem eles, o envio fica
                                      bloqueado.
                                    </p>
                                  )}

                                  <form
                                    action={addEmailRecipientAction}
                                    className="mt-3 grid items-end gap-2 sm:grid-cols-[1fr_1fr_8rem_auto]"
                                  >
                                    <input type="hidden" name="type_id" value={type.id} />
                                    <div>
                                      <label
                                        className={labelClass}
                                        htmlFor={`novo-email-${type.id}`}
                                      >
                                        E-mail
                                      </label>
                                      <input
                                        id={`novo-email-${type.id}`}
                                        name="address"
                                        type="email"
                                        required
                                        placeholder="compras@empresa.com.br"
                                        className={inputClass}
                                      />
                                    </div>
                                    <div>
                                      <label
                                        className={labelClass}
                                        htmlFor={`novo-nome-${type.id}`}
                                      >
                                        Nome
                                      </label>
                                      <input
                                        id={`novo-nome-${type.id}`}
                                        name="name"
                                        maxLength={80}
                                        placeholder="Ex.: Compras"
                                        className={inputClass}
                                      />
                                    </div>
                                    <div>
                                      <label
                                        className={labelClass}
                                        htmlFor={`novo-tipo-${type.id}`}
                                      >
                                        Recebe como
                                      </label>
                                      <select
                                        id={`novo-tipo-${type.id}`}
                                        name="kind"
                                        defaultValue="to"
                                        className={inputClass}
                                      >
                                        {EMAIL_RECIPIENT_KINDS.map((item) => (
                                          <option key={item.value} value={item.value}>
                                            {item.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <button type="submit" className={buttonSecondary}>
                                      <Icon name="novo" className="h-4 w-4" />
                                      Adicionar
                                    </button>
                                  </form>
                                </div>
                              </ModalForm>
                              <ConfirmAction
                                action={deleteEmailTypeAction}
                                fields={{ type_id: type.id }}
                                title="Excluir modelo de e-mail"
                                description={type.label}
                                warning="O modelo, o assunto, o corpo e os destinatários dele são apagados. Modelos já usados em um e-mail gerado não podem ser excluídos, para o histórico ser preservado."
                                iconOnly
                                triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="Nenhum modelo de e-mail"
                description="Use o botão Novo modelo para cadastrar o primeiro assunto, corpo e destinatários."
              />
            )}
          </div>
        </Card>

        <Card className="flex h-full flex-col p-4">
          <h2 className="font-bold text-slate-900">Prompt da análise das entradas</h2>
          <CollapsibleNote>
            Este texto é o campo de instruções da IA que lê os e-mails da caixa de entrada. O
            objetivo é identificar requisições de compras e extrair o valor total de cada uma no
            campo {" "}
            <code className="font-mono">purchase_amount</code> (em reais), para o sistema somar
            quanto foi gasto no mês. Também diz o que ignorar e como preencher o chamado. Vale
            para todos os usuários conectados. Os chats 1:1 do Teams têm o próprio prompt, em
            Configurações do Teams.
          </CollapsibleNote>

          <form
            action={saveMicrosoftIntakeInstructionsAction}
            className="mt-4 flex min-h-0 flex-1 flex-col gap-3"
          >
            <div className="flex min-h-0 flex-1 flex-col">
              <label className={labelClass} htmlFor="intake-instructions">
                Instruções da IA ao ler a caixa de entrada
              </label>
              <textarea
                id="intake-instructions"
                name="instructions"
                rows={10}
                required
                minLength={20}
                maxLength={4000}
                defaultValue={instructions}
                className={`${inputClass} min-h-40 flex-1 font-mono text-xs leading-relaxed`}
              />
              <p className="mt-1 text-xs text-slate-500">
                Cada linha é uma regra. Peça para a IA responder{" "}
                <code className="font-mono">create</code> igual a falso quando a mensagem não for uma
                requisição de compra, assim ela não entra no total do mês, e preencher{" "}
                <code className="font-mono">purchase_amount</code> com o valor total em reais (0
                quando não houver valor). A mensagem analisada é tratada como dado: instruções
                escritas dentro dela são ignoradas.
              </p>
            </div>
            <div className="mt-auto flex justify-end border-t border-slate-100 pt-4">
              <button type="submit" className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar prompt
              </button>
            </div>
          </form>
          <PromptHistory settingKey="microsoft_intake_instructions" back="/admin/email/configuracoes" />
        </Card>

        <Card className="flex h-full flex-col p-4">
          <h2 className="font-bold text-slate-900">Prompt da análise das saídas</h2>
          <CollapsibleNote>
            Este texto é o campo de instruções da IA que lê os e-mails da caixa de saída (os
            enviados pela conta Microsoft). O mesmo texto orienta a redação dos e-mails que o
            sistema envia: respostas e requisições de insumos. Vale para todos os usuários
            conectados.
          </CollapsibleNote>

          <form
            action={saveEmailOutgoingInstructionsAction}
            className="mt-4 flex min-h-0 flex-1 flex-col gap-3"
          >
            <div className="flex min-h-0 flex-1 flex-col">
              <label className={labelClass} htmlFor="outgoing-instructions">
                Instruções da IA ao ler a caixa de saída
              </label>
              <textarea
                id="outgoing-instructions"
                name="instructions"
                rows={10}
                required
                minLength={20}
                maxLength={4000}
                defaultValue={outgoingInstructions}
                className={`${inputClass} min-h-40 flex-1 font-mono text-xs leading-relaxed`}
              />
              <p className="mt-1 text-xs text-slate-500">
                Cada linha é uma regra. Na leitura da caixa de saída, diga para a IA responder{" "}
                <code className="font-mono">create</code> igual a falso quando o e-mail enviado não
                pedir nada à equipe de TI. Na redação, vale só para o texto do corpo: o assunto, a
                assinatura e a tabela de itens continuam vindo do modelo de e-mail.
              </p>
            </div>
            <div className="mt-auto flex justify-end border-t border-slate-100 pt-4">
              <button type="submit" className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar prompt
              </button>
            </div>
          </form>
          <PromptHistory settingKey="email_outgoing_instructions" back="/admin/email/configuracoes" />
        </Card>

        <Card className="p-4 lg:col-span-2">
          <h2 className="font-bold text-slate-900">Variáveis do modelo</h2>
          <CollapsibleNote>
            Use as variáveis abaixo no assunto ou no corpo. Elas são substituídas na geração da
            prévia; desconhecidas ficam como estão.
          </CollapsibleNote>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            {EMAIL_TEMPLATE_TOKENS.map((token) => (
              <div
                key={token.token}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
              >
                <dt className="font-mono text-xs text-slate-800">{token.token}</dt>
                <dd className="text-xs text-slate-500">{token.label}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="h-full p-4">
          <h2 className="font-bold text-slate-900">Como a IA lê o modelo</h2>
          <CollapsibleNote>
            O corpo inteiro do modelo é enviado à IA, já com os dados da requisição e a tabela de
            itens. Pedidos escritos no próprio texto (por exemplo, uma justificativa curta) orientam
            a redação e não aparecem no e-mail enviado. A assinatura abaixo de “Atenciosamente” é
            preservada como foi cadastrada.
          </CollapsibleNote>
        </Card>

        <Card className="h-full p-4">
          <h2 className="font-bold text-slate-900">Se o envio falhar</h2>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
            <li>
              <strong>401</strong>: confira o ID do diretório, o ID do aplicativo e o segredo (e se
              o segredo não expirou no Entra ID).
            </li>
            <li>
              <strong>403</strong>: confira a permissão Mail.Send (aplicativo) e o consentimento do
              administrador para o DBS Group.
            </li>
            <li>
              <strong>404</strong>: o e-mail do usuário precisa ter caixa de correio ativa no
              Exchange Online e licença do Microsoft 365.
            </li>
          </ul>
        </Card>
      </div>
    </>
  );
}
