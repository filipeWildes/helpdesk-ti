"use server";

/**
 * Ações das Configurações do WhatsApp (token do webhook, credenciais e envio).
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "../activity";
import { requireAdmin } from "../auth";
import { WHATSAPP_INBOX_PATH, WHATSAPP_SETTINGS_PATH } from "../routes";
import { setWhatsappIntakeInstructions } from "../settings";
import {
  getWhatsappMessage,
  saveWhatsappCredentials,
  sendWhatsappText,
  setWhatsappVerifyToken,
} from "../whatsapp";

/** Salva o token que a Meta envia na verificação da URL de retorno de chamada. */
export async function saveWhatsappVerifyTokenAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const token = String(formData.get("verify_token") ?? "").trim();

  if (token.length < 6 || token.length > 120) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?erro=token`);
  }

  setWhatsappVerifyToken(token);
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Token do webhook do WhatsApp atualizado",
    detail: `O token usado na verificação da URL de retorno de chamada da Meta foi alterado por ${admin.name}. O valor não é registrado no log.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(WHATSAPP_SETTINGS_PATH);
  redirect(`${WHATSAPP_SETTINGS_PATH}?ok=token`);
}

/**
 * Salva as credenciais do envio: ID do número (Phone Number ID), token de acesso
 * permanente e, opcional, a chave secreta do app usada na assinatura dos eventos.
 * Token e segredo vazios mantêm o valor já salvo.
 */
export async function saveWhatsappCredentialsAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const phoneNumberId = String(formData.get("phone_number_id") ?? "").replace(/\D+/g, "");
  const accessToken = String(formData.get("access_token") ?? "").trim();
  const appSecret = String(formData.get("app_secret") ?? "").trim();

  if (phoneNumberId.length < 5 || phoneNumberId.length > 40) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?erro=numero_id`);
  }
  if (accessToken && accessToken.length < 20) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?erro=token_acesso`);
  }
  if (appSecret && appSecret.length < 16) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?erro=segredo`);
  }

  saveWhatsappCredentials({ phoneNumberId, accessToken, appSecret });
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Credenciais do WhatsApp atualizadas",
    detail: `O ID do número${accessToken ? ", o token de acesso" : ""}${
      appSecret ? " e a chave secreta do app" : ""
    } do WhatsApp foram salvos por ${admin.name}. Os valores não são registrados no log.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(WHATSAPP_SETTINGS_PATH);
  redirect(`${WHATSAPP_SETTINGS_PATH}?ok=credenciais`);
}

/** Salva o prompt usado pela IA ao analisar as mensagens do WhatsApp. */
export async function saveWhatsappIntakeInstructionsAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const instructions = String(formData.get("instructions") ?? "").trim();
  if (instructions.length < 20) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?erro=instrucoes`);
  }

  setWhatsappIntakeInstructions(instructions);
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Prompt da análise do WhatsApp atualizado",
    detail: `O texto que orienta a IA ao ler as mensagens do WhatsApp foi atualizado por ${admin.name} (${instructions.length} caracteres).`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(WHATSAPP_SETTINGS_PATH);
  revalidatePath(WHATSAPP_INBOX_PATH);
  redirect(`${WHATSAPP_SETTINGS_PATH}?ok=instrucoes`);
}

/**
 * Envia uma mensagem de texto pela Cloud API. O resultado volta na URL com
 * `teste=1`, para a janela do teste de envio reabrir com o aviso dentro dela.
 */
export async function sendWhatsappMessageAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const to = String(formData.get("to") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();

  if (!to || !body) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?teste=1&erro=dados_envio`);
  }

  const result = await sendWhatsappText(to, body);
  if (!result.ok) {
    redirect(
      `${WHATSAPP_SETTINGS_PATH}?teste=1&erro=envio&motivo=${encodeURIComponent(
        (result.error ?? "Falha no envio.").slice(0, 180),
      )}`,
    );
  }

  logActivity({
    kind: "sistema",
    action: "Envio",
    summary: "Mensagem enviada pelo WhatsApp",
    detail: `Uma mensagem de texto foi enviada pelo WhatsApp para ${to} por ${admin.name}. O conteúdo não é registrado no log.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(WHATSAPP_SETTINGS_PATH);
  redirect(`${WHATSAPP_SETTINGS_PATH}?teste=1&ok=enviada`);
}

/**
 * Reenvia o texto de uma mensagem já guardada para o mesmo número. O botão
 * **Reenviar** da lista do teste de envio usa esta ação.
 */
export async function resendWhatsappMessageAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(String(formData.get("id") ?? "").replace(/\D+/g, ""));
  const message = Number.isFinite(id) && id > 0 ? getWhatsappMessage(id) : null;

  if (!message || !message.body.trim()) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?teste=1&erro=mensagem`);
  }

  const result = await sendWhatsappText(message.phone, message.body);
  if (!result.ok) {
    redirect(
      `${WHATSAPP_SETTINGS_PATH}?teste=1&erro=reenvio&motivo=${encodeURIComponent(
        (result.error ?? "Falha no envio.").slice(0, 180),
      )}`,
    );
  }

  logActivity({
    kind: "sistema",
    action: "Envio",
    summary: "Mensagem reenviada pelo WhatsApp",
    detail: `O texto de uma mensagem foi reenviado pelo WhatsApp para ${message.phone} por ${admin.name}. O conteúdo não é registrado no log.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(WHATSAPP_SETTINGS_PATH);
  redirect(`${WHATSAPP_SETTINGS_PATH}?teste=1&ok=enviada`);
}
