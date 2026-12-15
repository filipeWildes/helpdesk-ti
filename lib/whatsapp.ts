/**
 * WhatsApp (Cloud API da Meta): credenciais, token do webhook, envio e mensagens.
 *
 * As credenciais e o token ficam em `app_settings`, com o ambiente como alternativa:
 * `whatsapp_phone_number_id`, `whatsapp_access_token`, `whatsapp_app_secret` e
 * `whatsapp_verify_token`. As mensagens recebidas e as enviadas pelo site ficam em
 * `whatsapp_messages`, na ordem em que chegaram ou saíram.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getDb } from "./db";
import { getSetting, setSetting } from "./settings";

/** Chave do token de verificação do webhook em `app_settings`. */
export const WHATSAPP_VERIFY_TOKEN_SETTING = "whatsapp_verify_token";

/** Chave do ID do número (Phone Number ID) usado no envio. */
export const WHATSAPP_PHONE_NUMBER_ID_SETTING = "whatsapp_phone_number_id";

/** Chave do token de acesso permanente (System User Token). */
export const WHATSAPP_ACCESS_TOKEN_SETTING = "whatsapp_access_token";

/** Chave da chave secreta do app, usada para conferir a assinatura dos eventos. */
export const WHATSAPP_APP_SECRET_SETTING = "whatsapp_app_secret";

/** Endereço do webhook no próprio site; a Meta chama este caminho. */
export const WHATSAPP_WEBHOOK_PATH = "/api/whatsapp/webhook";

/** Chave do endereço fixo da URL de retorno de chamada (`whatsapp_callback_url`). */
export const WHATSAPP_CALLBACK_URL_SETTING = "whatsapp_callback_url";

/** Versão do Graph API usada no envio. */
export const WHATSAPP_DEFAULT_API_VERSION = "v23.0";

/** Valor salvo no banco; vazio quando nunca foi preenchido. */
function stored(key: string): string {
  return (getSetting(key) ?? "").trim();
}

/** Valor do banco ou, sem ele, do ambiente. */
function storedOrEnv(key: string, env: string): string {
  return stored(key) || (process.env[env] ?? "").trim();
}

/** Token de verificação efetivo (banco ou `WHATSAPP_VERIFY_TOKEN`). */
export function whatsappVerifyToken(): string {
  return storedOrEnv(WHATSAPP_VERIFY_TOKEN_SETTING, "WHATSAPP_VERIFY_TOKEN");
}

/**
 * Confere o token que a Meta enviou na verificação.
 *
 * Vale o token salvo na tela e também `WHATSAPP_VERIFY_TOKEN` do ambiente: assim o
 * site funciona tanto por quem cola o token na tela quanto por quem prefere a
 * variável da Vercel. Espaços nas pontas são ignorados.
 */
export function whatsappVerifyTokenMatches(candidate: string): boolean {
  const value = candidate.trim();
  if (!value) return false;
  const accepted = new Set(
    [stored(WHATSAPP_VERIFY_TOKEN_SETTING), (process.env.WHATSAPP_VERIFY_TOKEN ?? "").trim()].filter(
      Boolean,
    ),
  );
  return accepted.has(value);
}

/** Grava o token; vazio apaga o registro e volta a valer o do ambiente. */
export function setWhatsappVerifyToken(value: string): string {
  const token = value.trim().slice(0, 120);
  if (!token) {
    getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(WHATSAPP_VERIFY_TOKEN_SETTING);
    return "";
  }
  setSetting(WHATSAPP_VERIFY_TOKEN_SETTING, token);
  return token;
}

/**
 * Endereço fixo da URL de retorno de chamada, salvo pelo administrador primário.
 * Vazio significa que a tela usa o host do acesso em curso.
 */
export function whatsappCallbackUrl(): string {
  return stored(WHATSAPP_CALLBACK_URL_SETTING);
}

/** Grava o endereço fixo; vazio apaga o registro e volta ao host do acesso. */
export function setWhatsappCallbackUrl(value: string): string {
  const url = value.trim().replace(/\/+$/, "").slice(0, 300);
  if (!url) {
    getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(WHATSAPP_CALLBACK_URL_SETTING);
    return "";
  }
  setSetting(WHATSAPP_CALLBACK_URL_SETTING, url);
  return url;
}

/** Cria um token aleatório quando ainda não existe nenhum; o valor fica salvo. */
export function ensureWhatsappVerifyToken(): string {
  const current = whatsappVerifyToken();
  if (current) return current;
  return setWhatsappVerifyToken(randomBytes(12).toString("hex"));
}

/** Credenciais do envio, na ordem banco → ambiente. */
export interface WhatsappCredentials {
  phoneNumberId: string;
  accessToken: string;
  appSecret: string;
  apiVersion: string;
}

export function whatsappCredentials(): WhatsappCredentials {
  return {
    phoneNumberId: storedOrEnv(WHATSAPP_PHONE_NUMBER_ID_SETTING, "WHATSAPP_PHONE_NUMBER_ID"),
    accessToken: storedOrEnv(WHATSAPP_ACCESS_TOKEN_SETTING, "WHATSAPP_ACCESS_TOKEN"),
    appSecret: storedOrEnv(WHATSAPP_APP_SECRET_SETTING, "WHATSAPP_APP_SECRET"),
    apiVersion:
      (process.env.WHATSAPP_API_VERSION ?? "").trim() || WHATSAPP_DEFAULT_API_VERSION,
  };
}

/**
 * Grava as credenciais. Token de acesso e segredo vazios mantêm o valor atual;
 * o ID do número vazio apaga o registro.
 */
export function saveWhatsappCredentials(input: {
  phoneNumberId: string;
  accessToken: string;
  appSecret: string;
}): void {
  const phoneNumberId = input.phoneNumberId.replace(/\D+/g, "").slice(0, 40);
  if (phoneNumberId) {
    setSetting(WHATSAPP_PHONE_NUMBER_ID_SETTING, phoneNumberId);
  } else {
    getDb().prepare("DELETE FROM app_settings WHERE key = ?").run(WHATSAPP_PHONE_NUMBER_ID_SETTING);
  }

  const accessToken = input.accessToken.trim().slice(0, 600);
  if (accessToken) setSetting(WHATSAPP_ACCESS_TOKEN_SETTING, accessToken);

  const appSecret = input.appSecret.trim().slice(0, 200);
  if (appSecret) setSetting(WHATSAPP_APP_SECRET_SETTING, appSecret);
}

/** Mostra só o fim de um valor secreto, para a tela não exibir o valor inteiro. */
export function maskSecret(value: string): string {
  const text = value.trim();
  if (!text) return "";
  if (text.length <= 8) return "••••";
  return `••••${text.slice(-4)}`;
}

/** Número no formato da Meta: só dígitos, com o código do país. */
export function normalizeWhatsappPhone(value: string): string {
  let digits = value.replace(/\D+/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  // Número brasileiro sem o código do país: 10 ou 11 dígitos (DDD + número).
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits.slice(0, 20);
}

/**
 * Confere a assinatura `X-Hub-Signature-256` dos eventos.
 *
 * Sem a chave secreta do app salva, a conferência não é feita e o evento é aceito —
 * é o caso de quem ainda está no primeiro teste. Com a chave salva, a assinatura
 * passa a ser obrigatória.
 */
export function verifyWhatsappSignature(rawBody: string, header: string): boolean {
  const secret = whatsappCredentials().appSecret;
  if (!secret) return true;

  const received = (header ?? "").trim();
  if (!received.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const given = received.slice("sha256=".length);
  if (given.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(given, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

/** Direção da mensagem: o que o cliente mandou ou o que o site enviou. */
export type WhatsappDirection = "in" | "out";

/** Guarda uma mensagem recebida ou enviada; chamado pelo webhook e pelo envio. */
export function saveWhatsappMessage(input: {
  phone: string;
  name?: string;
  kind?: string;
  body?: string;
  direction?: WhatsappDirection;
  receivedAt?: string;
  /** Id da mensagem na Meta (`wamid`): a mesma entrega não é gravada duas vezes. */
  externalId?: string;
}): boolean {
  const db = getDb();
  const externalId = (input.externalId ?? "").trim().slice(0, 200);
  const values = [
    input.receivedAt ?? new Date().toISOString(),
    input.phone.trim().slice(0, 40) || "—",
    (input.name ?? "").trim().slice(0, 120),
    (input.kind ?? "text").trim().slice(0, 40),
    (input.body ?? "").trim().slice(0, 2000),
    input.direction === "out" ? "out" : "in",
  ];

  // A Meta repete a entrega quando não recebe o 200 a tempo. Com o id da mensagem,
  // a segunda gravação é ignorada em vez de duplicar a conversa e a análise.
  if (externalId) {
    const result = db
      .prepare(
        `INSERT INTO whatsapp_messages (received_at, phone, name, kind, body, direction, external_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(external_id) DO NOTHING`,
      )
      .run(...values, externalId);
    return result.changes > 0;
  }

  db.prepare(
    `INSERT INTO whatsapp_messages (received_at, phone, name, kind, body, direction)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(...values);
  return true;
}

/** Início e fim do dia local da mensagem, com o rótulo do dia. */
function dayBounds(iso: string): { start: string; end: string; day: string } | null {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return null;
  const date = new Date(time);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    day: date.toLocaleDateString("pt-BR"),
  };
}

/**
 * Conversa do dia da mensagem: todas as mensagens do mesmo número, recebidas e
 * enviadas, da meia-noite à meia-noite do dia local. É este texto que a IA lê e
 * que a tela mostra ao clicar na mensagem. A leitura vem daqui, do código; o
 * prompt da tela de configurações só dá regras de análise.
 */
export function whatsappDayConversation(
  phone: string,
  at: string,
): { day: string; text: string } {
  const bounds = dayBounds(at);
  if (!bounds) return { day: "", text: "" };

  const rows = getDb()
    .prepare(
      `SELECT received_at, body, COALESCE(direction, 'in') AS direction
         FROM whatsapp_messages
        WHERE phone = ? AND received_at >= ? AND received_at < ?
        ORDER BY received_at, id`,
    )
    .all(phone, bounds.start, bounds.end) as Array<{
    received_at: string;
    body: string;
    direction: string;
  }>;

  const text = rows
    .map((row) => {
      const hour = new Date(row.received_at).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });
      const who = row.direction === "out" ? "Equipe" : "Cliente";
      return `${who} (${hour}): ${row.body || "(mensagem sem texto)"}`;
    })
    .join("\n");

  return { day: bounds.day, text };
}

/** Só os dígitos do número, para comparar o do cadastro com o da Meta. */
function phoneDigits(value: string): string {
  const digits = value.replace(/\D+/g, "");
  return digits.length > 11 ? digits.slice(-11) : digits;
}

/**
 * Nome de cada remetente do WhatsApp.
 *
 * O cadastro de equipamentos guarda o telefone do celular e o usuário
 * responsável. Quando o número da mensagem é o mesmo do inventário, a lista
 * mostra o nome do usuário; sem correspondência, mostra o próprio número.
 */
export function whatsappSenderLabels(phones: string[]): Map<string, string> {
  const byDigits = new Map<string, string>();
  if (phones.length) {
    const rows = getDb()
      .prepare(
        `SELECT e.phone_number, u.name
           FROM equipment e
           JOIN users u ON u.id = e.user_id
          WHERE length(trim(e.phone_number)) > 0`,
      )
      .all() as Array<{ phone_number: string; name: string }>;
    for (const row of rows) {
      const digits = phoneDigits(row.phone_number);
      if (digits.length >= 8 && !byDigits.has(digits)) byDigits.set(digits, row.name);
    }
  }

  const labels = new Map<string, string>();
  for (const phone of phones) {
    labels.set(phone, byDigits.get(phoneDigits(phone)) ?? phone);
  }
  return labels;
}

/**
 * Usuário do cadastro dono do número que escreveu no WhatsApp.
 *
 * O telefone do celular fica em `equipment.phone_number`, com o responsável em
 * `equipment.user_id`. Só os dígitos contam, então `(11) 98812-4401` e
 * `5511988124401` são o mesmo número. Sem telefone no inventário, ninguém.
 */
export function whatsappUserByPhone(phone: string): number | undefined {
  const digits = phoneDigits(phone);
  if (digits.length < 8) return undefined;
  const rows = getDb()
    .prepare(
      `SELECT e.phone_number, e.user_id
         FROM equipment e
        WHERE e.user_id IS NOT NULL AND length(trim(e.phone_number)) > 0`,
    )
    .all() as Array<{ phone_number: string; user_id: number }>;
  return rows.find((row) => phoneDigits(row.phone_number) === digits)?.user_id;
}

/**
 * Prévia da conversa do dia em uma linha: as duas últimas falas, com quem falou.
 * É o texto que a lista mostra na coluna Mensagem.
 */
export function whatsappConversationPreview(phone: string, at: string, limit = 180): string {
  const { text } = whatsappDayConversation(phone, at);
  const preview = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-2)
    .join(" · ");
  return preview.length > limit ? `${preview.slice(0, limit)}…` : preview;
}

/**
 * Histórico do dia de uma entrada da caixa de entrada (`wa:<id>`). Sem a
 * mensagem guardada, devolve texto vazio.
 */
export function whatsappMessageHistory(externalId: string): { day: string; text: string } {
  const id = Number(String(externalId).replace(/^wa:/, ""));
  if (!Number.isFinite(id) || id <= 0) return { day: "", text: "" };
  const row = getDb()
    .prepare("SELECT phone, received_at FROM whatsapp_messages WHERE id = ?")
    .get(id) as { phone: string; received_at: string } | undefined;
  if (!row) return { day: "", text: "" };
  return whatsappDayConversation(row.phone, row.received_at);
}

/** Canal do chamado aberto pelo WhatsApp: o canal de WhatsApp do cadastro. */
export function whatsappChannelSlug(): string {
  const channels = getDb()
    .prepare("SELECT slug, name FROM form_options WHERE kind = 'canal' ORDER BY id")
    .all() as Array<{ slug: string; name: string }>;
  return (
    channels.find((channel) => channel.slug === "whatsapp")?.slug ??
    channels.find((channel) => /whats/i.test(channel.name))?.slug ??
    channels[0]?.slug ??
    "portal"
  );
}

/** Total de mensagens guardadas, para o resumo da tela. */
export function whatsappMessageCount(): number {
  const row = getDb().prepare("SELECT COUNT(*) AS total FROM whatsapp_messages").get() as {
    total: number;
  };
  return row.total;
}

/** Resultado do envio: ou a Meta aceitou, ou o motivo volta para a tela. */
export interface WhatsappSendResult {
  ok: boolean;
  error?: string;
}

/**
 * Envia uma mensagem de texto pela Cloud API.
 *
 * Vale a janela de 24 horas da Meta: texto livre só depois de o cliente escrever.
 * Para iniciar a conversa, é preciso um modelo (template) aprovado no painel.
 */
export async function sendWhatsappText(to: string, body: string): Promise<WhatsappSendResult> {
  const credentials = whatsappCredentials();
  if (!credentials.phoneNumberId || !credentials.accessToken) {
    return {
      ok: false,
      error: "Preencha o ID do número e o token de acesso antes de enviar.",
    };
  }

  const phone = normalizeWhatsappPhone(to);
  if (phone.length < 10) {
    return { ok: false, error: "Informe o número do destinatário com DDD e código do país." };
  }

  const text = body.trim().slice(0, 4096);
  if (!text) return { ok: false, error: "Escreva a mensagem antes de enviar." };

  const url = `https://graph.facebook.com/${credentials.apiVersion}/${credentials.phoneNumberId}/messages`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: phone,
        type: "text",
        text: { preview_url: false, body: text },
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, error: "Não foi possível falar com a Meta. Verifique a conexão e tente de novo." };
  }

  const raw = await response.text();
  let parsed: unknown = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const detail = parsed as
      | { error?: { error_user_msg?: string; message?: string } }
      | null;
    const message =
      detail?.error?.error_user_msg?.trim() ||
      detail?.error?.message?.trim() ||
      `A Meta recusou o envio (HTTP ${response.status}).`;
    return { ok: false, error: message.slice(0, 300) };
  }

  saveWhatsappMessage({ phone, kind: "text", body: text, direction: "out" });
  return { ok: true };
}
