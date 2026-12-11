/**
 * WhatsApp (Cloud API da Meta): token de verificação do webhook e as mensagens
 * recebidas pelo endereço de retorno de chamada.
 *
 * O token fica em `app_settings` (`whatsapp_verify_token`) e é o mesmo valor que
 * o administrador cola em **Verificar token** no painel da Meta. As mensagens
 * entregues pela Meta ficam em `whatsapp_messages`, na ordem em que chegaram.
 */

import { randomBytes } from "node:crypto";
import { getDb } from "./db";
import { getSetting, setSetting } from "./settings";

/** Chave do token de verificação do webhook em `app_settings`. */
export const WHATSAPP_VERIFY_TOKEN_SETTING = "whatsapp_verify_token";

/** Endereço do webhook no próprio site; a Meta chama este caminho. */
export const WHATSAPP_WEBHOOK_PATH = "/api/whatsapp/webhook";

/** Token salvo no banco; sem ele, vale `WHATSAPP_VERIFY_TOKEN` do ambiente. */
export function whatsappVerifyToken(): string {
  const stored = (getSetting(WHATSAPP_VERIFY_TOKEN_SETTING) ?? "").trim();
  if (stored) return stored;
  return (process.env.WHATSAPP_VERIFY_TOKEN ?? "").trim();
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

/** Cria um token aleatório quando ainda não existe nenhum; o valor fica salvo. */
export function ensureWhatsappVerifyToken(): string {
  const current = whatsappVerifyToken();
  if (current) return current;
  return setWhatsappVerifyToken(randomBytes(12).toString("hex"));
}

/** Rótulo em português de cada tipo de mensagem entregue pela Meta. */
const KIND_LABELS: Record<string, string> = {
  text: "Texto",
  image: "Imagem",
  audio: "Áudio",
  video: "Vídeo",
  document: "Documento",
  sticker: "Figurinha",
  location: "Localização",
  contacts: "Contato",
  button: "Botão",
  interactive: "Resposta",
  reaction: "Reação",
  system: "Sistema",
  status: "Status",
};

export function whatsappKindLabel(kind: string): string {
  const key = (kind ?? "").trim();
  if (!key) return "Outro";
  return KIND_LABELS[key] ?? key;
}

export interface WhatsappMessage {
  id: number;
  received_at: string;
  phone: string;
  name: string;
  kind: string;
  body: string;
}

/** Guarda uma mensagem recebida; chamado pelo webhook a cada evento da Meta. */
export function saveWhatsappMessage(input: {
  phone: string;
  name?: string;
  kind?: string;
  body?: string;
  receivedAt?: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO whatsapp_messages (received_at, phone, name, kind, body)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      input.receivedAt ?? new Date().toISOString(),
      input.phone.trim().slice(0, 40) || "—",
      (input.name ?? "").trim().slice(0, 120),
      (input.kind ?? "text").trim().slice(0, 40),
      (input.body ?? "").trim().slice(0, 2000),
    );
}

/** Últimas mensagens recebidas, da mais nova para a mais antiga. */
export function listWhatsappMessages(limit = 20): WhatsappMessage[] {
  return getDb()
    .prepare(
      `SELECT id, received_at, phone, name, kind, body
         FROM whatsapp_messages
        ORDER BY id DESC
        LIMIT ?`,
    )
    .all(limit) as unknown as WhatsappMessage[];
}

/** Total de mensagens guardadas, para o resumo da tela. */
export function whatsappMessageCount(): number {
  const row = getDb().prepare("SELECT COUNT(*) AS total FROM whatsapp_messages").get() as {
    total: number;
  };
  return row.total;
}
