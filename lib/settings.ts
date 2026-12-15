/**
 * Preferências gerais do sistema, gravadas em `app_settings` (chave/valor).
 *
 * Só o administrador altera esses valores; a leitura é feita pelo servidor em cada
 * abertura de chamado.
 */

import { getDb } from "./db";

/** Chave da preferência que liga ou desliga a análise de chamados por IA. */
export const AI_TRIAGE_SETTING = "ai_triage_enabled";

/** Chave da API do provedor em uso, salva pelo administrador na tela de Configurações. */
export const AI_API_KEY_SETTING = "ai_api_key";

/** Lista das chaves de API cadastradas, em JSON, na ordem em que foram criadas. */
export const AI_API_KEYS_SETTING = "ai_api_keys";

/** Id da chave da lista que está em uso (o valor efetivo fica em `ai_api_key`). */
export const AI_ACTIVE_KEY_SETTING = "ai_api_key_id";

/** Tarefas analisadas por IA; cada uma escolhe o próprio provedor. */
export type AiTask = "chamados" | "email" | "teams" | "whatsapp";

export const AI_TASKS: Array<{ value: AiTask; label: string; note: string }> = [
  {
    value: "chamados",
    label: "Chamados",
    note: "Título, categoria, criticidade, prioridade, fila e equipamento do relato.",
  },
  {
    value: "email",
    label: "E-mails",
    note: "Leitura da caixa de entrada do Outlook e o corpo dos e-mails do módulo.",
  },
  {
    value: "teams",
    label: "Chats do Teams",
    note: "Leitura dos chats 1:1 do Teams.",
  },
  {
    value: "whatsapp",
    label: "WhatsApp",
    note: "Leitura das mensagens recebidas pelo WhatsApp.",
  },
];

/**
 * Chave de cada tarefa no banco. `ai_provider` é a dos chamados (a escolha que já
 * existia); os e-mails e os chats do Teams passaram a ter a própria escolha.
 */
export const AI_PROVIDER_TASK_SETTINGS: Record<AiTask, string> = {
  chamados: "ai_provider",
  email: "ai_provider_email",
  teams: "ai_provider_teams",
  whatsapp: "ai_provider_whatsapp",
};

/** Provedor de IA dos chamados (a mesma escolha de sempre). */
export const AI_PROVIDER_SETTING = AI_PROVIDER_TASK_SETTINGS.chamados;

/** Marca que a configuração da Microsoft foi adicionada à lista de configurações de API. */
export const MICROSOFT_CONFIG_LISTED_SETTING = "microsoft_config_listed";

/** Chaves das credenciais do Graph usadas pelos chamados e pelas entradas. */
const MICROSOFT_CREDENTIAL_KEYS = ["email_tenant_id", "email_client_id", "email_client_secret"];

/** Credenciais do Microsoft Graph preenchidas no banco. */
function microsoftCredentialsSaved(): boolean {
  const placeholders = MICROSOFT_CREDENTIAL_KEYS.map(() => "?").join(", ");
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS total FROM app_settings
        WHERE key IN (${placeholders}) AND length(trim(value)) > 0`,
    )
    .get(...MICROSOFT_CREDENTIAL_KEYS) as { total: number };
  return row.total === MICROSOFT_CREDENTIAL_KEYS.length;
}

/** Conta Microsoft vinculada por algum usuário. */
function microsoftAccountLinked(): boolean {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS total FROM microsoft_accounts WHERE refresh_token <> ''")
    .get() as { total: number };
  return row.total > 0;
}

/** Data em que a configuração da Microsoft foi salva pela última vez. */
function microsoftConfigUpdatedAt(): string | null {
  const placeholders = MICROSOFT_CREDENTIAL_KEYS.map(() => "?").join(", ");
  const row = getDb()
    .prepare(
      `SELECT MAX(updated_at) AS updated_at FROM app_settings
        WHERE key IN (${placeholders}) AND length(trim(value)) > 0`,
    )
    .get(...MICROSOFT_CREDENTIAL_KEYS) as { updated_at: string | null };
  return row.updated_at ?? null;
}

/**
 * A configuração da Microsoft aparece na lista de configurações de API do sistema.
 *
 * A remoção pela lista vale até a configuração ser salva de novo (`1`). Quando a
 * marca não existe — banco restaurado de um backup feito antes desta lista —, a
 * configuração que já estava salva volta a aparecer. Se ela foi recuperada no
 * banco depois da remoção (credenciais ou conta mais novas que a marca), volta
 * também, sem precisar salvar pela tela.
 */
export function isMicrosoftConfigListed(): boolean {
  const value = getSetting(MICROSOFT_CONFIG_LISTED_SETTING);
  if (value === "1") return true;

  const configured = microsoftCredentialsSaved() || microsoftAccountLinked();
  if (!configured) return false;
  if (value !== "0") return true;

  const listed = getDb()
    .prepare("SELECT updated_at FROM app_settings WHERE key = ?")
    .get(MICROSOFT_CONFIG_LISTED_SETTING) as { updated_at: string } | undefined;
  const configAt = microsoftConfigUpdatedAt();
  return Boolean(configAt && (!listed || configAt > listed.updated_at));
}

/** Adiciona ou tira a configuração da Microsoft da lista; os valores salvos ficam. */
export function setMicrosoftConfigListed(listed: boolean): void {
  setSetting(MICROSOFT_CONFIG_LISTED_SETTING, listed ? "1" : "0");
}

/** Nome da configuração da Microsoft na lista de configurações de API. */
export const MICROSOFT_CONFIG_LABEL_SETTING = "microsoft_config_label";

/** Nome exibido na lista; o padrão vale enquanto o administrador não salva. */
export function microsoftConfigLabel(): string {
  return (getSetting(MICROSOFT_CONFIG_LABEL_SETTING) ?? "").trim() || "API Microsoft";
}

/** Grava o nome da configuração; vazio volta ao padrão. */
export function setMicrosoftConfigLabel(label: string): string {
  const value = label.trim().slice(0, 60);
  setSetting(MICROSOFT_CONFIG_LABEL_SETTING, value);
  return value || "API Microsoft";
}

/** Instruções do administrador para a análise de e-mails e chats do Teams. */
export const MICROSOFT_INTAKE_INSTRUCTIONS_SETTING = "microsoft_intake_instructions";

/** Liga ou desliga a análise automática das entradas (e-mails e Teams). */
export const MICROSOFT_AUTO_SYNC_SETTING = "microsoft_auto_sync_enabled";

/** Provedores que a tela de Configurações → I.A. oferece, na ordem exibida. */
export type AiProviderChoice = "copilot" | "gemini" | "openai" | "anthropic";

export const AI_PROVIDERS: Array<{
  value: AiProviderChoice;
  label: string;
  note: string;
  needsKey: boolean;
}> = [
  {
    value: "copilot",
    label: "Microsoft 365 Copilot",
    note: "Usa a conta Microsoft vinculada pelo administrador primário, com as permissões delegadas do Copilot no Graph. A API do Copilot está em versão beta.",
    needsKey: false,
  },
  {
    value: "gemini",
    label: "Google Gemini",
    note: "Usa uma chave do Google AI Studio (AIza… ou AQ.…).",
    needsKey: true,
  },
  {
    value: "openai",
    label: "OpenAI",
    note: "Usa uma chave sk-… da OpenAI ou de um gateway compatível (AI_BASE_URL).",
    needsKey: true,
  },
  {
    value: "anthropic",
    label: "Anthropic",
    note: "Usa uma chave sk-ant-… da Anthropic.",
    needsKey: true,
  },
];

export function aiProviderLabel(value: string): string {
  return AI_PROVIDERS.find((provider) => provider.value === value)?.label ?? value;
}

export function aiTaskLabel(value: string): string {
  return AI_TASKS.find((task) => task.value === value)?.label ?? value;
}

/**
 * Prioridade de I.As da tarefa, na ordem em que serão tentadas. Guarda um JSON
 * (`["copilot","gemini"]`); um valor antigo, de provedor único, é lido como a
 * primeira opção. Depois da última I.A., a análise cai nas regras locais.
 */
export function aiProviderPriority(task: AiTask = "chamados"): AiProviderChoice[] {
  const raw = (getSetting(AI_PROVIDER_TASK_SETTINGS[task]) ?? "").trim();
  if (!raw) return [];
  let values: string[] = [raw];
  if (raw.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      values = Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string")
        : [];
    } catch {
      values = [];
    }
  }
  const priority: AiProviderChoice[] = [];
  for (const value of values) {
    const provider = AI_PROVIDERS.find((item) => item.value === value.trim().toLowerCase());
    if (provider && !priority.includes(provider.value)) priority.push(provider.value);
  }
  return priority.slice(0, 3);
}

/** Primeira I.A. da tarefa; `null` quando nenhuma prioridade foi escolhida. */
export function aiProviderChoice(task: AiTask = "chamados"): AiProviderChoice | null {
  return aiProviderPriority(task)[0] ?? null;
}

/**
 * Grava a prioridade da tarefa (até três provedores, sem repetir). Devolve a
 * lista salva ou `null` quando algum valor não é um provedor conhecido.
 */
export function setAiProviderPriority(
  task: AiTask,
  values: string[],
): AiProviderChoice[] | null {
  const priority: AiProviderChoice[] = [];
  for (const value of values) {
    const provider = AI_PROVIDERS.find((item) => item.value === value.trim().toLowerCase());
    if (!provider) return null;
    if (!priority.includes(provider.value)) priority.push(provider.value);
  }
  setSetting(AI_PROVIDER_TASK_SETTINGS[task], priority.length ? JSON.stringify(priority) : "");
  return priority.slice(0, 3);
}

/** Volta ao automático: sem prioridade, vale a chave em uso. */
export function clearAiProviderChoice(task: AiTask): void {
  setSetting(AI_PROVIDER_TASK_SETTINGS[task], "");
}

/** Chave do tempo de espera de cada I.A. da tarefa (JSON com os segundos). */
export const AI_PROVIDER_TIMEOUT_TASK_SETTINGS: Record<AiTask, string> = {
  chamados: "ai_provider_timeouts",
  email: "ai_provider_timeouts_email",
  teams: "ai_provider_timeouts_teams",
  whatsapp: "ai_provider_timeouts_whatsapp",
};

/** Espera padrão de cada I.A. antes de passar para a próxima: 30 segundos. */
export const DEFAULT_AI_PROVIDER_TIMEOUT_SECONDS = 30;

/** Limites do tempo de espera configurável, em segundos. */
export const AI_PROVIDER_TIMEOUT_MIN = 1;
export const AI_PROVIDER_TIMEOUT_MAX = 120;

/**
 * Tempo de espera de cada posição da prioridade (1ª, 2ª e 3ª I.A.). Sem valor
 * salvo, cada uma espera 30 segundos antes de passar a vez para a próxima.
 */
export function aiProviderTimeouts(task: AiTask = "chamados"): number[] {
  const raw = (getSetting(AI_PROVIDER_TIMEOUT_TASK_SETTINGS[task]) ?? "").trim();
  let values: unknown[] = [];
  if (raw.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      values = Array.isArray(parsed) ? parsed : [];
    } catch {
      values = [];
    }
  }
  return [0, 1, 2].map((index) => {
    const value = Number(values[index]);
    if (!Number.isFinite(value) || value <= 0) return DEFAULT_AI_PROVIDER_TIMEOUT_SECONDS;
    return Math.min(AI_PROVIDER_TIMEOUT_MAX, Math.max(AI_PROVIDER_TIMEOUT_MIN, Math.trunc(value)));
  });
}

/** Grava o tempo de espera de cada posição; devolve os valores salvos. */
export function setAiProviderTimeouts(task: AiTask, values: number[]): number[] {
  const saved = [0, 1, 2].map((index) => {
    const value = Number(values[index]);
    if (!Number.isFinite(value) || value <= 0) return DEFAULT_AI_PROVIDER_TIMEOUT_SECONDS;
    return Math.min(AI_PROVIDER_TIMEOUT_MAX, Math.max(AI_PROVIDER_TIMEOUT_MIN, Math.trunc(value)));
  });
  setSetting(AI_PROVIDER_TIMEOUT_TASK_SETTINGS[task], JSON.stringify(saved));
  return saved;
}

/**
 * Texto de fábrica das instruções de análise dos e-mails da caixa de entrada.
 *
 * A caixa de entrada de e-mails serve para identificar requisições de compras:
 * o valor total de cada pedido vai no campo `purchase_amount` (reais), para o
 * sistema somar quanto foi gasto no mês.
 */
export const DEFAULT_MICROSOFT_INTAKE_INSTRUCTIONS = [
  "Leia o e-mail inteiro — assunto, corpo, tabelas, assinatura e todo o histórico de respostas e encaminhamentos — antes de classificar.",
  "O objetivo desta caixa de entrada é identificar requisições de compras: pedidos para adquirir materiais, equipamentos, insumos, serviços ou licenças, incluindo pedido de cotação, autorização de compra e ordem de compra enviados por qualquer setor.",
  "Marque create igual a true somente quando a mensagem pedir a compra ou a cotação de algo. Aviso, newsletter, recibo, convite, conversa pessoal e pedido que não seja de compra devem voltar com create igual a false e os demais campos vazios.",
  "Extraia o valor total do pedido em reais no campo purchase_amount, como número sem símbolo de moeda: use o total da requisição, somando os itens e multiplicando valor unitário pela quantidade quando necessário.",
  "Se o pedido citar parcelas, use o valor total da compra, não o valor de cada parcela. Se citar desconto, use o valor com desconto.",
  "Entenda valores no formato brasileiro: R$ 1.234,56 equivale a 1234.56, R$ 1.200 equivale a 1200 e R$ 350 equivale a 350. Valores sem centavos também valem.",
  "Quando o e-mail não informar valor nenhum, ou só pedir orçamento sem números, use purchase_amount igual a 0 e não invente valor.",
  "Em respostas e encaminhamentos do mesmo assunto, considere a requisição uma vez só: resuma o pedido pelo valor total atual e não some o mesmo valor de novo. Se a mensagem for apenas confirmação, agradecimento ou resposta como ok, use create igual a false.",
  "Use o assunto como pista, mas confirme no corpo: assunto genérico (\"URGENTE\", \"Re:\", \"Encaminhamento:\") não é pedido por si só.",
  "Ignore newsletters, avisos automáticos, recibos, convites de agenda, mensagens de sistema e conversas pessoais sem relação com o trabalho.",
  "O remetente e o setor vêm do cadastro do usuário pelo e-mail de origem; não copie dados da assinatura para o relato.",
  "Quando o e-mail citar prazo, data de necessidade, patrimônio, filial, quantidade ou fornecedor, registre exatamente como está escrito.",
  "Classifique categoria, prioridade, fila e equipamento com os itens do cadastro mais próximos do pedido; não invente nomes.",
  "Se o histórico da conversa já tratar do mesmo assunto, resuma o pedido no estado atual e diga o que já foi respondido.",
  "Se o e-mail não for uma requisição de compra, responda com create igual a false e purchase_amount igual a 0.",
].join("\n");

/** Texto de fábrica das instruções de análise dos chats 1:1 do Teams. */
export const DEFAULT_TEAMS_INTAKE_INSTRUCTIONS = [
  "Leia o chat 1:1 do Teams inteiro, do começo ao fim, antes de classificar: uma mensagem isolada costuma não ter contexto.",
  "Abra um chamado quando o participante relatar um problema, pedir ajuda com equipamento, sistema, acesso, impressão ou insumo, ou pedir uma ação de TI — mesmo em frase curta, informal ou em mensagem de áudio.",
  "Complete o pedido com o que vier depois no chat: detalhes, tentativas já feitas e o resultado esperado pelo participante.",
  "Ignore conversas pessoais, combinados de horário, avisos automáticos do Teams, mensagens de sistema, links soltos e respostas vazias como \"ok\" e \"obrigado\".",
  "O participante do chat pode não estar no cadastro: não invente patrimônio, setor, filial ou prazo que não estejam escritos.",
  "Quando a conversa citar equipamento, patrimônio, filial ou prazo, registre exatamente como foi escrito.",
  "Se o chat não for um pedido de suporte, responda com create igual a false.",
].join("\n");

/**
 * Texto de fábrica antigo (pedido de suporte genérico), ainda gravado em quem
 * salvou o prompt sem alterar. Ao ler, ele vale como o texto novo: o objetivo
 * da caixa de entrada de e-mails passou a ser requisições de compras e valores.
 */
function isLegacyIntakeInstructions(value: string): boolean {
  const text = value.trim();
  return (
    text.startsWith("Leia o e-mail inteiro — assunto, corpo, assinatura") &&
    text.includes("Se o e-mail não for um pedido de suporte, responda com create igual a false.")
  );
}

/** Instruções salvas pelo administrador (as de fábrica quando nunca foram alteradas). */
export function microsoftIntakeInstructions(): string {
  const stored = getSetting(MICROSOFT_INTAKE_INSTRUCTIONS_SETTING);
  if (!stored || !stored.trim()) return DEFAULT_MICROSOFT_INTAKE_INSTRUCTIONS;
  if (isLegacyIntakeInstructions(stored)) return DEFAULT_MICROSOFT_INTAKE_INSTRUCTIONS;
  return stored;
}

export function setMicrosoftIntakeInstructions(value: string, author?: SettingAuthor): void {
  savePromptSetting(MICROSOFT_INTAKE_INSTRUCTIONS_SETTING, value, author);
}

/**
 * Texto de fábrica das instruções da IA que escreve os e-mails de saída do módulo
 * E-mail (respostas e requisições). O prompt das entradas fica em
 * `microsoft_intake_instructions`; este é o das saídas.
 */
export const DEFAULT_EMAIL_OUTGOING_INSTRUCTIONS = [
  "Ao ler a caixa de saída, trate o e-mail como mensagem escrita pela equipe de TI: reconheça o pedido, o destinatário e o prazo que ele menciona.",
  "Responda create igual a falso quando o e-mail enviado não pedir nada à equipe de TI.",
  "Ao escrever, escreva em nome da equipe de TI da DBS Group, em português do Brasil, com tom cordial, direto e sem formalidade excessiva.",
  "Comece pelo pedido ou pela resposta e mantenha o texto curto: um parágrafo de abertura, os dados e o fechamento.",
  "Preserve todos os dados do modelo e da requisição: nomes, setores, filiais, prazos, quantidades, patrimônios e valores não podem mudar.",
  "Repita os nomes dos materiais como foram recebidos, sem corrigir, abreviar ou traduzir.",
  "Mantenha a tabela de itens do modelo exatamente como está: Item, Descrição, Quantidade e Especificação/Marca.",
  "Não invente informação nova, não prometa prazo que não esteja escrito e não inclua assunto nem assinatura: eles entram automáticos.",
].join("\n");

/**
 * Prompt próprio dos e-mails de saída: vale para a leitura da caixa de saída e para
 * a redação dos e-mails que o sistema envia.
 */
export const EMAIL_OUTGOING_INSTRUCTIONS_SETTING = "email_outgoing_instructions";

export function emailOutgoingInstructions(): string {
  const stored = getSetting(EMAIL_OUTGOING_INSTRUCTIONS_SETTING);
  return stored && stored.trim() ? stored : DEFAULT_EMAIL_OUTGOING_INSTRUCTIONS;
}

export function setEmailOutgoingInstructions(value: string, author?: SettingAuthor): void {
  savePromptSetting(EMAIL_OUTGOING_INSTRUCTIONS_SETTING, value, author);
}

/** Prompt próprio da análise dos chats 1:1 do Teams, com texto de fábrica próprio. */
export const TEAMS_INTAKE_INSTRUCTIONS_SETTING = "teams_intake_instructions";

export function teamsIntakeInstructions(): string {
  const stored = getSetting(TEAMS_INTAKE_INSTRUCTIONS_SETTING);
  return stored && stored.trim() ? stored : DEFAULT_TEAMS_INTAKE_INSTRUCTIONS;
}

export function setTeamsIntakeInstructions(value: string, author?: SettingAuthor): void {
  savePromptSetting(TEAMS_INTAKE_INSTRUCTIONS_SETTING, value, author);
}

/** Texto de fábrica das instruções de análise das mensagens do WhatsApp. */
export const DEFAULT_WHATSAPP_INTAKE_INSTRUCTIONS = [
  "Leia a mensagem recebida pelo WhatsApp inteira antes de classificar; o texto pode ser curto e informal.",
  "Abra um chamado quando a pessoa relatar um problema, pedir ajuda com equipamento, sistema, acesso, impressão ou insumo, ou pedir uma ação de TI.",
  "Use o nome e o número do contato como dados de origem; não invente patrimônio, setor, filial ou prazo que não estejam escritos.",
  "Quando a mensagem citar equipamento, patrimônio, filial ou prazo, registre exatamente como foi escrito.",
  "Ignore mensagens de saudação, agradecimento, figurinha, corrente, propaganda e conversa pessoal sem relação com o trabalho.",
  "Se a mensagem não for um pedido de suporte, responda com create igual a false.",
].join("\n");

/** Prompt próprio da análise das mensagens do WhatsApp. */
export const WHATSAPP_INTAKE_INSTRUCTIONS_SETTING = "whatsapp_intake_instructions";

export function whatsappIntakeInstructions(): string {
  const stored = getSetting(WHATSAPP_INTAKE_INSTRUCTIONS_SETTING);
  return stored && stored.trim() ? stored : DEFAULT_WHATSAPP_INTAKE_INSTRUCTIONS;
}

export function setWhatsappIntakeInstructions(value: string, author?: SettingAuthor): void {
  savePromptSetting(WHATSAPP_INTAKE_INSTRUCTIONS_SETTING, value, author);
}

/** A análise automática das entradas fica ligada enquanto o administrador não desligar. */
export function isMicrosoftAutoSyncEnabled(): boolean {
  return getSetting(MICROSOFT_AUTO_SYNC_SETTING) !== "0";
}

export function setMicrosoftAutoSyncEnabled(enabled: boolean): void {
  setSetting(MICROSOFT_AUTO_SYNC_SETTING, enabled ? "1" : "0");
}

/** Minutos entre as análises automáticas dos e-mails (1 a 1.440). */
export const MICROSOFT_ANALYSIS_MINUTES_SETTING = "microsoft_analysis_minutes";
export const DEFAULT_MICROSOFT_ANALYSIS_MINUTES = 10;

/** Intervalo escolhido pelo administrador; 10 minutos quando nunca foi alterado. */
export function microsoftAnalysisMinutes(): number {
  const raw = Number.parseInt(getSetting(MICROSOFT_ANALYSIS_MINUTES_SETTING) ?? "", 10);
  if (!Number.isFinite(raw)) return DEFAULT_MICROSOFT_ANALYSIS_MINUTES;
  return Math.min(1440, Math.max(1, raw));
}

/** Grava o intervalo; devolve o valor salvo depois de limitar a 1–1.440 minutos. */
export function setMicrosoftAnalysisMinutes(minutes: number): number {
  const value = Number.isFinite(minutes)
    ? Math.min(1440, Math.max(1, Math.trunc(minutes)))
    : DEFAULT_MICROSOFT_ANALYSIS_MINUTES;
  setSetting(MICROSOFT_ANALYSIS_MINUTES_SETTING, String(value));
  return value;
}

/** Minutos entre as análises automáticas dos chats do Teams (1 a 1.440). */
export const TEAMS_ANALYSIS_MINUTES_SETTING = "teams_analysis_minutes";
export const DEFAULT_TEAMS_ANALYSIS_MINUTES = 10;

/** Intervalo do Teams escolhido pelo administrador; 10 minutos quando nunca foi alterado. */
export function teamsAnalysisMinutes(): number {
  const raw = Number.parseInt(getSetting(TEAMS_ANALYSIS_MINUTES_SETTING) ?? "", 10);
  if (!Number.isFinite(raw)) return DEFAULT_TEAMS_ANALYSIS_MINUTES;
  return Math.min(1440, Math.max(1, raw));
}

/** Grava o intervalo do Teams; devolve o valor salvo depois de limitar a 1–1.440 minutos. */
export function setTeamsAnalysisMinutes(minutes: number): number {
  const value = Number.isFinite(minutes)
    ? Math.min(1440, Math.max(1, Math.trunc(minutes)))
    : DEFAULT_TEAMS_ANALYSIS_MINUTES;
  setSetting(TEAMS_ANALYSIS_MINUTES_SETTING, String(value));
  return value;
}

/** Chave do ambiente que o administrador excluiu da lista e não deve voltar sozinha. */
export const AI_ENV_KEY_DISMISSED_SETTING = "ai_env_key_dismissed";

/** Uma chave de API de IA cadastrada pelo administrador. */
export interface AiApiKeyEntry {
  id: string;
  label: string;
  key: string;
  created_at: string;
}

export function getSetting(key: string): string | null {
  const row = getDb()
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(key, value, new Date().toISOString());
}

/* ------------------------------------------------------------------ *
 * Histórico dos prompts
 * ------------------------------------------------------------------ */

/** Quem alterou o texto: o administrador que salvou a tela. */
export interface SettingAuthor {
  id?: number | null;
  name?: string;
}

/** Uma versão guardada de um prompt (o texto que estava valendo antes da troca). */
export interface SettingVersion {
  id: number;
  value: string;
  author_name: string;
  created_at: string;
}

/** Prompt de cada chave, com o nome que aparece no histórico. */
export const PROMPT_SETTING_LABELS: Record<string, string> = {
  microsoft_intake_instructions: "Instruções da IA ao ler a caixa de entrada",
  email_outgoing_instructions: "Instruções da IA ao ler a caixa de saída",
  teams_intake_instructions: "Instruções da IA ao ler os chats do Teams",
  whatsapp_intake_instructions: "Instruções da IA ao ler o WhatsApp",
  ai_provider: "Prioridade das I.A. — chamados",
  ai_provider_email: "Prioridade das I.A. — e-mails",
  ai_provider_teams: "Prioridade das I.A. — Teams",
  ai_provider_whatsapp: "Prioridade das I.A. — WhatsApp",
};

/** Guarda o texto anterior de uma chave; a lista fica limitada às 30 versões mais novas. */
export function recordSettingVersion(
  key: string,
  value: string,
  author?: SettingAuthor,
): void {
  const text = value.trim();
  if (!text) return;
  const db = getDb();
  db.prepare(
    `INSERT INTO setting_versions (key, value, author_id, author_name, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(key, text, author?.id ?? null, (author?.name ?? "").slice(0, 120), new Date().toISOString());

  // O histórico do prompt é curto: 30 versões bastam para voltar atrás.
  db.prepare(
    `DELETE FROM setting_versions
      WHERE key = ? AND id NOT IN (
        SELECT id FROM setting_versions WHERE key = ? ORDER BY id DESC LIMIT 30
      )`,
  ).run(key, key);
}

/** Versões guardadas de um prompt, da mais nova para a mais antiga. */
export function listSettingVersions(key: string, limit = 5): SettingVersion[] {
  return getDb()
    .prepare(
      `SELECT id, value, author_name, created_at FROM setting_versions
        WHERE key = ? ORDER BY id DESC LIMIT ?`,
    )
    .all(key, limit) as unknown as SettingVersion[];
}

/** Versão guardada que pertence à chave informada, ou `null`. */
export function getSettingVersion(key: string, id: number): SettingVersion | null {
  if (!Number.isFinite(id) || id <= 0) return null;
  const row = getDb()
    .prepare(
      "SELECT id, value, author_name, created_at FROM setting_versions WHERE id = ? AND key = ?",
    )
    .get(id, key) as SettingVersion | undefined;
  return row ?? null;
}

/**
 * Salva um prompt guardando o texto anterior no histórico. Sem mudança no texto,
 * nada é gravado; o autor entra no histórico junto com a versão antiga.
 */
function savePromptSetting(key: string, value: string, author?: SettingAuthor): void {
  const next = value.trim();
  const previous = (getSetting(key) ?? "").trim();
  if (previous === next) return;
  if (previous) recordSettingVersion(key, previous, author);
  setSetting(key, next);
}

/** Devolve uma versão antiga ao prompt, guardando o texto atual no histórico. */
export function restoreSettingVersion(
  key: string,
  id: number,
  author?: SettingAuthor,
): SettingVersion | null {
  if (!(key in PROMPT_SETTING_LABELS)) return null;
  const version = getSettingVersion(key, id);
  if (!version) return null;
  savePromptSetting(key, version.value, author);
  return version;
}

/** Preferência do administrador; sem registro, a IA fica ativada quando há chave. */
export function isAiTriageEnabled(): boolean {
  return getSetting(AI_TRIAGE_SETTING) !== "0";
}

/** Provedores desativados pelo administrador no quadro de status dos serviços de I.A. */
export const AI_DISABLED_PROVIDERS_SETTING = "ai_disabled_providers";

/** Provedores desativados, na ordem da tela. */
export function aiDisabledProviders(): AiProviderChoice[] {
  const raw = (getSetting(AI_DISABLED_PROVIDERS_SETTING) ?? "").trim();
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return AI_PROVIDERS.map((provider) => provider.value).filter((value) =>
      parsed.includes(value),
    );
  } catch {
    return [];
  }
}

/** Uma I.A. desativada não analisa nada até ser ativada de novo. */
export function isAiProviderEnabled(provider: AiProviderChoice): boolean {
  return !aiDisabledProviders().includes(provider);
}

/** Liga ou desliga uma I.A. sem apagar a chave nem a prioridade salva. */
export function setAiProviderEnabled(provider: AiProviderChoice, enabled: boolean): void {
  const others = aiDisabledProviders().filter((value) => value !== provider);
  setSetting(
    AI_DISABLED_PROVIDERS_SETTING,
    JSON.stringify(enabled ? others : [...others, provider]),
  );
}

/** Chave salva pela tela de Configurações; `null` quando não há nenhuma. */
export function getAiApiKey(): string | null {
  const value = getSetting(AI_API_KEY_SETTING)?.trim();
  return value ? value : null;
}

export function setAiApiKey(value: string): void {
  setSetting(AI_API_KEY_SETTING, value.trim());
}

export function clearAiApiKey(): void {
  getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(AI_API_KEY_SETTING);
}

/** Chave fornecida apenas pelo ambiente do servidor; `null` quando não há nenhuma. */
export function environmentAiApiKey(): string | null {
  for (const value of [
    process.env.AI_API_KEY,
    process.env.OPENAI_API_KEY,
    process.env.ANTHROPIC_API_KEY,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
  ]) {
    const key = (value ?? "").trim();
    if (key) return key;
  }
  return null;
}

function readAiApiKeys(): AiApiKeyEntry[] {
  const raw = getSetting(AI_API_KEYS_SETTING);
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const entry = item as Record<string, unknown>;
      const key = typeof entry.key === "string" ? entry.key.trim() : "";
      if (!key) return [];
      return [
        {
          id: typeof entry.id === "string" && entry.id ? entry.id : crypto.randomUUID(),
          label:
            typeof entry.label === "string" && entry.label.trim()
              ? entry.label.trim()
              : "Chave salva",
          key,
          created_at:
            typeof entry.created_at === "string" && entry.created_at
              ? entry.created_at
              : new Date().toISOString(),
        },
      ];
    });
  } catch {
    return [];
  }
}

function writeAiApiKeys(entries: AiApiKeyEntry[]): void {
  if (!entries.length) {
    getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(AI_API_KEYS_SETTING);
    return;
  }
  setSetting(AI_API_KEYS_SETTING, JSON.stringify(entries));
}

function describeEntry(key: string): string {
  return key.length > 8 ? `${key.slice(0, 4)}…${key.slice(-4)}` : "chave salva";
}

function createAiApiKeyEntry(key: string, label: string): AiApiKeyEntry {
  return {
    id: crypto.randomUUID(),
    label,
    key,
    created_at: new Date().toISOString(),
  };
}

/**
 * Lista as chaves cadastradas. A chave em uso sempre aparece na lista, com edição e
 * exclusão como as demais: uma chave salva antes desta lista existir (ou que tenha
 * ficado fora dela) entra automaticamente, com o id que já estiver marcado como ativo.
 * A chave do ambiente também entra, uma única vez, a menos que o administrador a exclua.
 */
export function listAiApiKeys(): AiApiKeyEntry[] {
  let entries = readAiApiKeys();
  let changed = false;

  const current = getAiApiKey();
  if (current && !entries.some((entry) => entry.key === current)) {
    const entry = createAiApiKeyEntry(current, "Chave em uso");
    entries = [...entries, entry];
    if (!getSetting(AI_ACTIVE_KEY_SETTING)?.trim()) {
      setSetting(AI_ACTIVE_KEY_SETTING, entry.id);
    }
    changed = true;
  }

  const envKey = environmentAiApiKey();
  if (
    !current &&
    envKey &&
    envKey !== getSetting(AI_ENV_KEY_DISMISSED_SETTING) &&
    !entries.some((entry) => entry.key === envKey)
  ) {
    const entry = createAiApiKeyEntry(envKey, "Chave do ambiente");
    entries = [...entries, entry];
    setAiApiKey(envKey);
    setSetting(AI_ACTIVE_KEY_SETTING, entry.id);
    changed = true;
  }

  if (changed) writeAiApiKeys(entries);
  return entries;
}

/** Id da chave em uso; `null` quando nenhuma da lista está marcada. */
export function activeAiApiKeyId(): string | null {
  const id = getSetting(AI_ACTIVE_KEY_SETTING)?.trim();
  if (!id) return null;
  return readAiApiKeys().some((entry) => entry.id === id) ? id : null;
}

/** Define a chave da lista que alimenta a triagem por IA. */
export function activateAiApiKey(id: string): boolean {
  const entry = readAiApiKeys().find((item) => item.id === id);
  if (!entry) return false;
  setAiApiKey(entry.key);
  setSetting(AI_ACTIVE_KEY_SETTING, entry.id);
  return true;
}

/** Cadastra uma chave; a primeira chave cadastrada passa a ser a que está em uso. */
export function addAiApiKey(label: string, key: string): AiApiKeyEntry {
  const entries = listAiApiKeys();
  const entry: AiApiKeyEntry = {
    id: crypto.randomUUID(),
    label: label.trim() || `Chave ${describeEntry(key)}`,
    key: key.trim(),
    created_at: new Date().toISOString(),
  };
  writeAiApiKeys([...entries, entry]);
  if (!activeAiApiKeyId()) activateAiApiKey(entry.id);
  return entry;
}

/**
 * Altera o nome e/ou o valor de uma chave da lista. `key` vazia mantém o valor
 * atual; se a chave alterada estiver em uso, a triagem passa a usar o novo valor.
 */
export function updateAiApiKey(id: string, label: string, key: string | null): AiApiKeyEntry | null {
  const entries = listAiApiKeys();
  const current = entries.find((entry) => entry.id === id);
  if (!current) return null;

  const updated: AiApiKeyEntry = {
    ...current,
    label: label.trim() || current.label,
    key: key?.trim() ? key.trim() : current.key,
  };
  writeAiApiKeys(entries.map((entry) => (entry.id === id ? updated : entry)));
  if (activeAiApiKeyId() === id) setAiApiKey(updated.key);
  return updated;
}

/** Remove uma chave; se era a que estava em uso, a próxima da lista assume. */
export function removeAiApiKey(id: string): boolean {
  const entries = listAiApiKeys();
  const removed = entries.find((entry) => entry.id === id);
  const remaining = entries.filter((entry) => entry.id !== id);
  if (!removed || remaining.length === entries.length) return false;

  // Chave do ambiente excluída da lista não volta sozinha no próximo carregamento.
  if (removed.key === environmentAiApiKey()) {
    setSetting(AI_ENV_KEY_DISMISSED_SETTING, removed.key);
  }

  const wasActive = activeAiApiKeyId() === id;
  writeAiApiKeys(remaining);
  if (!wasActive) return true;

  const next = remaining[0];
  if (next) {
    activateAiApiKey(next.id);
  } else {
    clearAiApiKey();
    getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(AI_ACTIVE_KEY_SETTING);
  }
  return true;
}
