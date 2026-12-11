/**
 * Integração com o Microsoft 365 pela API do Microsoft Graph.
 *
 * Duas coisas usam este módulo:
 * - a conta Microsoft vinculada por usuário (login delegado, OAuth 2.0), usada para
 *   ler os e-mails da caixa de entrada e os chats 1:1 do Teams e abrir chamados;
 * - a IA do Microsoft 365 Copilot, que responde com o token da conta vinculada do
 *   administrador primário (a API do Copilot é beta e exige permissões delegadas).
 *
 * As credenciais do aplicativo (ID do diretório, ID do aplicativo e segredo) são as
 * mesmas do módulo E-mail. Os tokens ficam no banco local do servidor (tabela
 * `microsoft_accounts`) e nunca vão para o navegador nem para o log.
 */

import { getDb } from "./db";
import { emailCredentials } from "./email";
import { getSetting, setSetting } from "./settings";

const TOKEN_URL = "https://login.microsoftonline.com";
const GRAPH_URL = "https://graph.microsoft.com/v1.0";
const GRAPH_BETA_URL = "https://graph.microsoft.com/beta";

/** Caminho do retorno do login; precisa estar cadastrado no Entra ID como URI de redirecionamento. */
export const MICROSOFT_CALLBACK_PATH = "/api/microsoft/callback";

const OAUTH_STATE_SETTING = "microsoft_oauth_state";

/** Chave do endereço de retorno fixo (senão vale o host de cada requisição). */
export const MICROSOFT_REDIRECT_SETTING = "microsoft_redirect_uri";

/**
 * Permissões delegadas pedidas no login: leitura do perfil, dos e-mails e dos chats
 * e o pacote que a API do Copilot exige (Sites, Pessoas, transcrições, canais e
 * conectores externos). Quem autoriza vê a lista na tela da Microsoft.
 */
const MICROSOFT_SCOPES = [
  "offline_access",
  "openid",
  "profile",
  "User.Read",
  "Mail.Read",
  "Chat.Read",
  "ChannelMessage.Read.All",
  "Sites.Read.All",
  "People.Read.All",
  "OnlineMeetingTranscript.Read.All",
  "ExternalItem.Read.All",
].join(" ");

/** Conta Microsoft vinculada guardada no banco (sem os tokens). */
export interface MicrosoftAccountRow {
  user_id: number;
  account_id: string;
  account_email: string;
  account_name: string;
  tenant_id: string;
  scopes: string;
  expires_at: string | null;
  /** 1 = a análise automática das entradas deste usuário fica ligada. */
  auto_sync: number;
  connected_at: string;
  last_sync_at: string | null;
  last_error: string;
}

interface MicrosoftAccountWithTokens extends MicrosoftAccountRow {
  access_token: string;
  refresh_token: string;
}

const ACCOUNT_COLUMNS = `user_id, account_id, account_email, account_name, tenant_id,
  scopes, expires_at, auto_sync, connected_at, last_sync_at, last_error`;

function readAccount(userId: number): MicrosoftAccountWithTokens | undefined {
  return getDb()
    .prepare(
      `SELECT ${ACCOUNT_COLUMNS}, access_token, refresh_token
         FROM microsoft_accounts WHERE user_id = ?`,
    )
    .get(userId) as MicrosoftAccountWithTokens | undefined;
}

/** Situação exibida no perfil do usuário. */
export interface MicrosoftConnection {
  connected: boolean;
  accountEmail: string;
  accountName: string;
  autoSync: boolean;
  lastSyncAt: string | null;
  lastError: string;
  /** Credenciais do aplicativo (módulo E-mail) preenchidas. */
  appConfigured: boolean;
}

export function microsoftConnection(userId: number): MicrosoftConnection {
  const row = readAccount(userId);
  return {
    connected: Boolean(row?.refresh_token),
    accountEmail: row?.account_email ?? "",
    accountName: row?.account_name ?? "",
    autoSync: row ? row.auto_sync === 1 : true,
    lastSyncAt: row?.last_sync_at ?? null,
    lastError: row?.last_error ?? "",
    appConfigured: microsoftAppReady(),
  };
}

function microsoftAppReady(): boolean {
  const credentials = emailCredentials();
  return Boolean(credentials.tenantId && credentials.clientId && credentials.clientSecret);
}

/** Conta Microsoft do administrador primário, usada pela IA do Copilot no sistema. */
export function primaryMicrosoftUserId(): number | null {
  const row = getDb()
    .prepare(
      `SELECT m.user_id
         FROM microsoft_accounts m
         JOIN users u ON u.id = m.user_id
        WHERE u.active = 1 AND u.is_primary = 1 AND m.refresh_token <> ''
        ORDER BY m.connected_at DESC
        LIMIT 1`,
    )
    .get() as { user_id: number } | undefined;
  return row?.user_id ?? null;
}

/** Contas com a análise automática ligada, das que fazem mais tempo sem sincronizar. */
export function listMicrosoftAutoSyncUsers(limit = 3): number[] {
  const rows = getDb()
    .prepare(
      `SELECT m.user_id
         FROM microsoft_accounts m
         JOIN users u ON u.id = m.user_id
        WHERE u.active = 1 AND m.auto_sync = 1 AND m.refresh_token <> ''
        ORDER BY COALESCE(m.last_sync_at, '') ASC
        LIMIT ?`,
    )
    .all(Math.max(1, limit)) as Array<{ user_id: number }>;
  return rows.map((row) => row.user_id);
}

export function setMicrosoftAutoSync(userId: number, enabled: boolean): boolean {
  const result = getDb()
    .prepare("UPDATE microsoft_accounts SET auto_sync = ? WHERE user_id = ?")
    .run(enabled ? 1 : 0, userId);
  return Number(result.changes) > 0;
}

/** Remove o vínculo e os tokens; a conta Microsoft continua válida na Microsoft. */
export function disconnectMicrosoftAccount(userId: number): boolean {
  const result = getDb()
    .prepare("DELETE FROM microsoft_accounts WHERE user_id = ?")
    .run(userId);
  return Number(result.changes) > 0;
}

/* ------------------------------------------------------------------ *
 * Login delegado (OAuth 2.0)
 * ------------------------------------------------------------------ */

/**
 * Endereço de retorno do login: o cadastrado no banco/ambiente ou, por padrão, o
 * próprio site no caminho `MICROSOFT_CALLBACK_PATH`.
 */
export function microsoftRedirectUri(origin: string): string {
  const configured = microsoftConfiguredRedirectUri();
  if (configured) return configured;
  return `${origin.trim().replace(/\/+$/, "")}${MICROSOFT_CALLBACK_PATH}`;
}

/** Endereço de retorno fixo configurado (banco ou ambiente); vazio quando não há. */
export function microsoftConfiguredRedirectUri(): string {
  return (
    getSetting(MICROSOFT_REDIRECT_SETTING) ??
    process.env.MICROSOFT_REDIRECT_URI ??
    ""
  )
    .trim()
    .replace(/\/+$/, "");
}

/** Grava (ou limpa, com texto vazio) o endereço de retorno fixo. */
export function setMicrosoftRedirectUri(value: string): void {
  const uri = value.trim().replace(/\/+$/, "");
  if (!uri) {
    getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(MICROSOFT_REDIRECT_SETTING);
    return;
  }
  setSetting(MICROSOFT_REDIRECT_SETTING, uri);
}

export interface MicrosoftAuthorizeResult {
  url: string | null;
  error: string;
}

/** Monta o endereço de autorização da Microsoft e guarda o estado do retorno. */
export function startMicrosoftAuthorization(
  userId: number,
  origin: string,
): MicrosoftAuthorizeResult {
  const credentials = emailCredentials();
  if (!credentials.tenantId || !credentials.clientId || !credentials.clientSecret) {
    return {
      url: null,
      error:
        "Complete o ID do diretório, o ID do aplicativo e o segredo em Administração → Configurações → E-mail.",
    };
  }

  const redirectUri = microsoftRedirectUri(origin);
  const state = crypto.randomUUID();
  setSetting(
    OAUTH_STATE_SETTING,
    JSON.stringify({ state, userId, redirectUri, createdAt: new Date().toISOString() }),
  );

  const params = new URLSearchParams({
    client_id: credentials.clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    response_mode: "query",
    scope: MICROSOFT_SCOPES,
    state,
    // Deixa escolher a conta: cada usuário vincula a própria conta corporativa.
    prompt: "select_account",
  });

  return {
    url: `${TOKEN_URL}/${encodeURIComponent(credentials.tenantId)}/oauth2/v2.0/authorize?${params.toString()}`,
    error: "",
  };
}

interface PendingAuthorization {
  state: string;
  userId: number;
  redirectUri: string;
  createdAt: string;
}

interface TokenResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: string | null;
  scopes: string;
  error: string;
}

function describeOAuthFailure(status: number, detail: string): string {
  if (status === 400 && /invalid_grant|expired|revoked/i.test(detail)) {
    return "A autorização anterior não vale mais. Clique em “Conectar conta Microsoft” para autorizar de novo.";
  }
  if (status === 400) {
    return "O login da Microsoft recusou a solicitação. Confira o endereço de retorno cadastrado no Entra ID (o mesmo desta tela).";
  }
  if (status === 401) {
    return "401 — o Microsoft 365 recusou o aplicativo. Confira o ID do diretório, o ID do aplicativo e o segredo (e se o segredo não expirou).";
  }
  if (status === 403) {
    return "403 — faltam permissões delegadas ou o consentimento do administrador no Entra ID para o DBS Group.";
  }
  return `${status}${detail ? ` — ${detail}` : ""}`;
}

async function exchangeToken(input: Record<string, string>): Promise<TokenResult> {
  const credentials = emailCredentials();
  const body = new URLSearchParams({
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    scope: MICROSOFT_SCOPES,
    ...input,
  });

  let response: Response;
  try {
    response = await fetch(
      `${TOKEN_URL}/${encodeURIComponent(credentials.tenantId)}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      },
    );
  } catch (error) {
    return {
      accessToken: "",
      refreshToken: "",
      expiresAt: null,
      scopes: "",
      error: `Não foi possível alcançar o login da Microsoft: ${
        error instanceof Error ? error.message : "erro de rede"
      }`,
    };
  }

  const data = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !data.access_token) {
    const detail = (data.error_description ?? data.error ?? "").split("\n")[0].slice(0, 300);
    return {
      accessToken: "",
      refreshToken: "",
      expiresAt: null,
      scopes: "",
      error: describeOAuthFailure(response.status, detail),
    };
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? input.refresh_token ?? "",
    expiresAt: data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000).toISOString()
      : null,
    scopes: data.scope ?? "",
    error: "",
  };
}

export interface MicrosoftAuthorizeCompletion {
  ok: boolean;
  error: string;
  userId: number | null;
}

/** Troca o código devolvido pela Microsoft pelo token do usuário e grava o vínculo. */
export async function completeMicrosoftAuthorization(
  state: string,
  code: string,
  refusal: string,
): Promise<MicrosoftAuthorizeCompletion> {
  const raw = getSetting(OAUTH_STATE_SETTING) ?? "";
  let pending: PendingAuthorization | null = null;
  try {
    pending = raw ? (JSON.parse(raw) as PendingAuthorization) : null;
  } catch {
    pending = null;
  }

  // O estado vale uma vez só: qualquer retorno consome o pedido pendente.
  getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(OAUTH_STATE_SETTING);

  if (!pending || !state || pending.state !== state) {
    return {
      ok: false,
      error: "A autorização expirou. Use “Conectar conta Microsoft” de novo.",
      userId: null,
    };
  }
  if (Date.now() - new Date(pending.createdAt).getTime() > 15 * 60 * 1000) {
    return {
      ok: false,
      error: "A autorização demorou mais de 15 minutos. Use “Conectar conta Microsoft” de novo.",
      userId: pending.userId,
    };
  }
  if (refusal) {
    return {
      ok: false,
      error: `A Microsoft não concluiu a autorização: ${refusal.slice(0, 200)}`,
      userId: pending.userId,
    };
  }
  if (!code) {
    return {
      ok: false,
      error: "O Microsoft 365 não devolveu o código de autorização.",
      userId: pending.userId,
    };
  }

  const tokens = await exchangeToken({
    grant_type: "authorization_code",
    code,
    redirect_uri: pending.redirectUri,
  });
  if (!tokens.accessToken) return { ok: false, error: tokens.error, userId: pending.userId };

  const profile = await graphJson<{
    id?: string;
    displayName?: string;
    mail?: string;
    userPrincipalName?: string;
  }>(`${GRAPH_URL}/me?$select=id,displayName,mail,userPrincipalName`, tokens.accessToken);

  const accountEmail = (
    profile.data?.mail ??
    profile.data?.userPrincipalName ??
    ""
  ).toLowerCase();
  const now = new Date().toISOString();
  const credentials = emailCredentials();

  getDb()
    .prepare(
      `INSERT INTO microsoft_accounts (
         user_id, account_id, account_email, account_name, tenant_id,
         access_token, refresh_token, scopes, expires_at, auto_sync,
         connected_at, last_sync_at, last_error
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NULL, '')
       ON CONFLICT(user_id) DO UPDATE SET
         account_id = excluded.account_id,
         account_email = excluded.account_email,
         account_name = excluded.account_name,
         tenant_id = excluded.tenant_id,
         access_token = excluded.access_token,
         refresh_token = excluded.refresh_token,
         scopes = excluded.scopes,
         expires_at = excluded.expires_at,
         connected_at = excluded.connected_at,
         last_error = ''`,
    )
    .run(
      pending.userId,
      profile.data?.id ?? "",
      accountEmail,
      profile.data?.displayName ?? "",
      credentials.tenantId,
      tokens.accessToken,
      tokens.refreshToken,
      tokens.scopes,
      tokens.expiresAt,
      now,
    );

  return { ok: true, error: "", userId: pending.userId };
}

/**
 * Token de acesso válido da conta vinculada, renovado com o token de atualização
 * quando estiver perto de expirar. `null` quando a conta não está vinculada.
 */
export async function microsoftAccessToken(userId: number): Promise<string | null> {
  const account = readAccount(userId);
  if (!account) return null;

  const expiresAt = account.expires_at ? new Date(account.expires_at).getTime() : 0;
  if (account.access_token && expiresAt > Date.now() + 60_000) return account.access_token;
  if (!account.refresh_token) return null;

  const tokens = await exchangeToken({
    grant_type: "refresh_token",
    refresh_token: account.refresh_token,
  });
  if (!tokens.accessToken) {
    getDb()
      .prepare("UPDATE microsoft_accounts SET last_error = ? WHERE user_id = ?")
      .run(tokens.error.slice(0, 300), userId);
    return null;
  }

  getDb()
    .prepare(
      `UPDATE microsoft_accounts
          SET access_token = ?, refresh_token = ?, expires_at = ?, scopes = ?, last_error = ''
        WHERE user_id = ?`,
    )
    .run(tokens.accessToken, tokens.refreshToken, tokens.expiresAt, tokens.scopes, userId);
  return tokens.accessToken;
}

/* ------------------------------------------------------------------ *
 * Chamadas ao Graph
 * ------------------------------------------------------------------ */

interface GraphResult<T> {
  data: T | null;
  status: number;
  error: string;
}

async function graphJson<T>(
  url: string,
  token: string,
  method: "GET" | "POST" = "GET",
  body?: unknown,
  timeoutMs = 20_000,
): Promise<GraphResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    return {
      data: null,
      status: 0,
      error: `Não foi possível alcançar o Microsoft Graph: ${
        error instanceof Error ? error.message : "erro de rede"
      }`,
    };
  }

  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as {
      error?: { message?: string; code?: string };
    };
    const message = (detail.error?.message ?? detail.error?.code ?? "").slice(0, 200);
    return {
      data: null,
      status: response.status,
      error: `${response.status}${message ? ` — ${message}` : ""}`,
    };
  }

  if (response.status === 204) return { data: null, status: 204, error: "" };
  const data = (await response.json().catch(() => null)) as T | null;
  return { data, status: response.status, error: "" };
}

/** Data do OData (sem milissegundos) para o filtro de `receivedDateTime`. */
function odataDate(iso: string): string {
  const parsed = new Date(iso);
  const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return `${safe.toISOString().slice(0, 19)}Z`;
}

/* ------------------------------------------------------------------ *
 * Leitura de e-mails e chats 1:1
 * ------------------------------------------------------------------ */

export interface MicrosoftEmailItem {
  id: string;
  subject: string;
  body: string;
  fromEmail: string;
  fromName: string;
  receivedAt: string;
}

/** E-mails da caixa de entrada recebidos a partir de `sinceIso`. */
export async function listMicrosoftEmails(
  token: string,
  sinceIso: string,
  limit = 10,
): Promise<MicrosoftEmailItem[]> {
  const params = new URLSearchParams({
    $top: String(Math.min(25, Math.max(1, limit))),
    $orderby: "receivedDateTime desc",
    $select: "id,subject,body,from,receivedDateTime",
    $filter: `receivedDateTime ge ${odataDate(sinceIso)}`,
  });

  const result = await graphJson<{
    value?: Array<{
      id?: string;
      subject?: string;
      body?: { content?: string };
      from?: { emailAddress?: { address?: string; name?: string } };
      receivedDateTime?: string;
    }>;
  }>(`${GRAPH_URL}/me/mailFolders/inbox/messages?${params.toString()}`, token);

  if (!result.data) return [];
  return (result.data.value ?? []).flatMap((item) => {
    const id = item.id ?? "";
    if (!id) return [];
    return [
      {
        id,
        subject: (item.subject ?? "").trim(),
        body: plainTextFromHtml(item.body?.content ?? ""),
        fromEmail: (item.from?.emailAddress?.address ?? "").toLowerCase(),
        fromName: item.from?.emailAddress?.name ?? "",
        receivedAt: item.receivedDateTime ?? "",
      },
    ];
  });
}

export interface MicrosoftSentEmailItem {
  id: string;
  subject: string;
  body: string;
  /** Destinatários do e-mail, separados por vírgula. */
  recipients: string;
  sentAt: string;
}

/** E-mails enviados pela conta a partir de `sinceIso` (pasta de enviados). */
export async function listMicrosoftSentEmails(
  token: string,
  sinceIso: string,
  limit = 10,
): Promise<MicrosoftSentEmailItem[]> {
  const params = new URLSearchParams({
    $top: String(Math.min(25, Math.max(1, limit))),
    $orderby: "sentDateTime desc",
    $select: "id,subject,body,toRecipients,sentDateTime",
    $filter: `sentDateTime ge ${odataDate(sinceIso)}`,
  });

  const result = await graphJson<{
    value?: Array<{
      id?: string;
      subject?: string;
      body?: { content?: string };
      toRecipients?: Array<{ emailAddress?: { address?: string; name?: string } }>;
      sentDateTime?: string;
    }>;
  }>(`${GRAPH_URL}/me/mailFolders/sentitems/messages?${params.toString()}`, token);

  if (!result.data) return [];
  return (result.data.value ?? []).flatMap((item) => {
    const id = item.id ?? "";
    if (!id) return [];
    const recipients = (item.toRecipients ?? [])
      .map((recipient) => recipient.emailAddress?.address ?? "")
      .filter(Boolean)
      .join(", ");
    return [
      {
        id,
        subject: (item.subject ?? "").trim(),
        body: plainTextFromHtml(item.body?.content ?? ""),
        recipients,
        sentAt: item.sentDateTime ?? "",
      },
    ];
  });
}

export interface MicrosoftChatItem {
  id: string;
  chatId: string;
  senderName: string;
  senderId: string;
  /** E-mail do participante (vem dos membros do chat), usado para achar o cadastro. */
  senderEmail: string;
  body: string;
  sentAt: string;
}

/**
 * Mensagens dos chats 1:1 do Teams recebidas a partir de `sinceIso`. As conversas
 * em grupo ficam de fora: o helpdesk recebe pedidos diretos, não conversas de equipe.
 */
export async function listMicrosoftChats(
  token: string,
  sinceIso: string,
  limit = 10,
  mineId = "",
): Promise<MicrosoftChatItem[]> {
  const chats = await graphJson<{
    value?: Array<{
      id?: string;
      chatType?: string;
      members?: Array<{ userId?: string; email?: string; displayName?: string }>;
    }>;
  }>(
    `${GRAPH_URL}/me/chats?$top=15&$expand=members&$select=id,chatType,lastUpdatedDateTime`,
    token,
  );
  if (!chats.data) return [];

  const since = new Date(sinceIso).getTime();
  const items: MicrosoftChatItem[] = [];

  for (const chat of chats.data.value ?? []) {
    if (items.length >= limit) break;
    if (chat.chatType !== "oneOnOne" || !chat.id) continue;

    // O e-mail de cada participante vem dos membros do chat: o Graph não expõe
    // o e-mail dentro da própria mensagem.
    const emails = new Map<string, string>();
    for (const member of chat.members ?? []) {
      if (member.userId && member.email) {
        emails.set(member.userId, member.email.toLowerCase());
      }
    }

    const messages = await graphJson<{
      value?: Array<{
        id?: string;
        messageType?: string;
        createdDateTime?: string;
        body?: { content?: string };
        from?: { user?: { id?: string; displayName?: string } };
      }>;
    }>(
      `${GRAPH_URL}/me/chats/${encodeURIComponent(chat.id)}/messages?$top=15`,
      token,
    );

    for (const message of messages.data?.value ?? []) {
      if (items.length >= limit) break;
      if (message.messageType && message.messageType !== "message") continue;
      const sentAt = message.createdDateTime ?? "";
      if (!sentAt || new Date(sentAt).getTime() < since) continue;
      const senderId = message.from?.user?.id ?? "";
      // As mensagens do próprio dono da conta já foram atendidas por ele.
      if (senderId && mineId && senderId === mineId) continue;
      const body = plainTextFromHtml(message.body?.content ?? "");
      if (body.length < 10) continue;
      items.push({
        id: message.id ?? "",
        chatId: chat.id,
        senderName: message.from?.user?.displayName ?? "",
        senderId,
        senderEmail: emails.get(senderId) ?? "",
        body,
        sentAt,
      });
    }
  }

  return items;
}

/** Texto de toda a conversa de um e-mail: a mensagem, as respostas e os encaminhamentos. */
export async function microsoftEmailThreadText(
  token: string,
  messageId: string,
): Promise<string> {
  const message = await graphJson<{ conversationId?: string }>(
    `${GRAPH_URL}/me/messages/${encodeURIComponent(messageId)}?$select=conversationId`,
    token,
  );
  const conversationId = message.data?.conversationId ?? "";
  if (!conversationId) return "";

  const params = new URLSearchParams({
    $top: "30",
    $orderby: "receivedDateTime asc",
    $select: "subject,body,from,receivedDateTime",
    $filter: `conversationId eq '${conversationId.replace(/'/g, "''")}'`,
  });
  const result = await graphJson<{
    value?: Array<{
      subject?: string;
      body?: { content?: string };
      from?: { emailAddress?: { address?: string; name?: string } };
      receivedDateTime?: string;
    }>;
  }>(`${GRAPH_URL}/me/messages?${params.toString()}`, token);

  return (result.data?.value ?? [])
    .map((item) => {
      const from = item.from?.emailAddress;
      const who = [from?.name, from?.address].filter(Boolean).join(" ");
      return `De: ${who}\nAssunto: ${item.subject ?? ""}\n\n${plainTextFromHtml(
        item.body?.content ?? "",
      )}`.trim();
    })
    .filter(Boolean)
    .join("\n\n---\n\n");
}

/** Texto de todas as mensagens de um chat 1:1 do Teams. */
export async function microsoftChatThreadText(
  token: string,
  chatId: string,
): Promise<string> {
  const messages = await graphJson<{
    value?: Array<{
      messageType?: string;
      createdDateTime?: string;
      body?: { content?: string };
      from?: { user?: { displayName?: string } };
    }>;
  }>(
    `${GRAPH_URL}/me/chats/${encodeURIComponent(chatId)}/messages?$top=30`,
    token,
  );

  return (messages.data?.value ?? [])
    .filter((item) => !item.messageType || item.messageType === "message")
    .map((item) =>
      `${item.from?.user?.displayName ?? "Participante"} (${item.createdDateTime ?? ""}):\n${plainTextFromHtml(
        item.body?.content ?? "",
      )}`.trim(),
    )
    .filter(Boolean)
    .join("\n\n---\n\n");
}

/* ------------------------------------------------------------------ *
 * IA do Microsoft 365 Copilot
 * ------------------------------------------------------------------ */

function copilotReplyText(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const value = data as Record<string, unknown>;

  if (typeof value.text === "string" && value.text.trim()) return value.text.trim();

  const message = value.message;
  if (message && typeof message === "object") {
    const text = (message as Record<string, unknown>).text;
    if (typeof text === "string" && text.trim()) return text.trim();
  }

  if (Array.isArray(value.messages)) {
    for (let index = value.messages.length - 1; index >= 0; index -= 1) {
      const item = value.messages[index];
      if (item && typeof item === "object") {
        const text = (item as Record<string, unknown>).text;
        if (typeof text === "string" && text.trim()) return text.trim();
      }
    }
  }

  return null;
}

/**
 * Pergunta ao Microsoft 365 Copilot usando a conta vinculada do administrador
 * primário. Devolve o texto da resposta ou o motivo da falha.
 *
 * A API do Copilot é beta: cria a conversa e envia a mensagem. Se o tenant não
 * liberar esse endpoint, a triagem avisa e segue com as regras locais.
 */
export async function requestCopilotAnswer(
  prompt: string,
  system: string,
): Promise<{ text: string | null; error: string }> {
  const userId = primaryMicrosoftUserId();
  if (!userId) {
    return {
      text: null,
      error:
        "Nenhuma conta Microsoft vinculada pelo administrador primário. Use “Conectar conta Microsoft” na configuração da Microsoft (I.A.).",
    };
  }

  const token = await microsoftAccessToken(userId);
  if (!token) {
    return {
      text: null,
      error:
        readAccount(userId)?.last_error ||
        "Não foi possível obter o token da conta Microsoft vinculada.",
    };
  }

  const conversation = await graphJson<{ id?: string; conversationId?: string }>(
    `${GRAPH_BETA_URL}/copilot/conversations`,
    token,
    "POST",
    {},
  );
  const conversationId = conversation.data?.id ?? conversation.data?.conversationId ?? "";
  if (!conversationId) {
    return {
      text: null,
      error: conversation.error || "O Graph não devolveu a conversa do Copilot (API beta).",
    };
  }

  const chat = await graphJson<unknown>(
    `${GRAPH_BETA_URL}/copilot/conversations/${encodeURIComponent(conversationId)}/chat`,
    token,
    "POST",
    {
      message: { text: `${system}\n\n${prompt}`.slice(0, 12_000) },
      locationHint: { timeZone: "America/Sao_Paulo" },
    },
    60_000,
  );
  if (!chat.data) {
    return { text: null, error: chat.error || "O Copilot não respondeu." };
  }

  const reply = copilotReplyText(chat.data);
  if (!reply) return { text: null, error: "O Copilot respondeu sem texto." };
  return { text: reply, error: "" };
}

/** Converte o HTML de um e-mail ou mensagem em texto simples para a análise. */
export function plainTextFromHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
