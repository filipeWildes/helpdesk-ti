"use server";

/**
 * Ações das Configurações do WhatsApp (token do webhook, credenciais e envio).
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "../activity";
import { isPrimaryAdmin, requireAdmin } from "../auth";
import { WHATSAPP_INBOX_PATH, WHATSAPP_SETTINGS_PATH } from "../routes";
import { setWhatsappIntakeInstructions } from "../settings";
import {
  WHATSAPP_WEBHOOK_PATH,
  getWhatsappMessage,
  saveWhatsappCredentials,
  sendWhatsappText,
  setWhatsappCallbackUrl,
  setWhatsappVerifyToken,
  whatsappCallbackUrl,
  whatsappVerifyToken,
} from "../whatsapp";

/** Endereço do webhook em uso: o fixo salvou pela tela ou o host do acesso atual. */
async function currentCallbackUrl(): Promise<string> {
  const fixed = whatsappCallbackUrl();
  if (fixed) return fixed;
  const store = await headers();
  const host = store.get("x-forwarded-host") ?? store.get("host") ?? "127.0.0.1:3001";
  const local = host.startsWith("127.0.0.1") || host.startsWith("localhost");
  const proto = store.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${proto}://${host}${WHATSAPP_WEBHOOK_PATH}`;
}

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
 * Salva o endereço fixo da URL de retorno de chamada. Só o administrador primário
 * altera; os demais administradores veem o endereço em leitura.
 */
export async function saveWhatsappCallbackUrlAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (!isPrimaryAdmin(admin)) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?erro=callback_permissao`);
  }

  const url = String(formData.get("callback_url") ?? "").trim().replace(/\/+$/, "");
  if (url && !/^https?:\/\/[^\s]+$/i.test(url)) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?erro=callback`);
  }
  if (url && !url.endsWith(WHATSAPP_WEBHOOK_PATH)) {
    redirect(`${WHATSAPP_SETTINGS_PATH}?erro=callback_caminho`);
  }

  setWhatsappCallbackUrl(url);
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: url ? "URL de retorno de chamada do WhatsApp fixada" : "URL de retorno de chamada do WhatsApp liberada",
    detail: url
      ? `O administrador primário ${admin.name} fixou o endereço do webhook do WhatsApp.`
      : `O administrador primário ${admin.name} voltou a usar o endereço automático do webhook do WhatsApp.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(WHATSAPP_SETTINGS_PATH);
  redirect(`${WHATSAPP_SETTINGS_PATH}?ok=callback`);
}

/**
 * Faz a mesma requisição GET que a Meta faz ao salvar o webhook e mostra o
 * resultado na própria tela: status, corpo e tempo de resposta.
 */
export async function testWhatsappWebhookAction(): Promise<void> {
  await requireAdmin();
  const base = await currentCallbackUrl();
  const target = `${base}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(
    whatsappVerifyToken(),
  )}&hub.challenge=12345`;
  const started = Date.now();
  const params = new URLSearchParams();

  try {
    const response = await fetch(target, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const body = (await response.text()).trim().slice(0, 40);
    params.set("verificacao", response.ok ? "ok" : "erro");
    params.set("status", String(response.status));
    params.set("ms", String(Date.now() - started));
    if (body) params.set("resposta", body);
    if (!response.ok) {
      params.set(
        "motivo",
        response.status === 403
          ? "A requisição voltou 403: o token enviado não confere com o salvo."
          : `A requisição voltou ${response.status}.`,
      );
    }
  } catch (error) {
    params.set("verificacao", "erro");
    params.set(
      "motivo",
      `Não foi possível chamar o endereço: ${
        error instanceof Error ? error.message : "falha desconhecida"
      }.`,
    );
  }

  revalidatePath(WHATSAPP_SETTINGS_PATH);
  redirect(`${WHATSAPP_SETTINGS_PATH}?${params.toString()}`);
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
