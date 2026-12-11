"use server";

/**
 * Ações das Configurações do WhatsApp (token do webhook).
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "../activity";
import { requireAdmin } from "../auth";
import { WHATSAPP_SETTINGS_PATH } from "../routes";
import { setWhatsappVerifyToken } from "../whatsapp";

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
