import { redirect } from "next/navigation";
import { EMAIL_INBOX_PATH } from "@/lib/routes";

/**
 * Endereço antigo da entrada de e-mails. A tela agora é a caixa de entrada do
 * módulo E-mail (`/admin/email/entrada`); este caminho só leva para lá.
 */
export default function LegacyIntakePage() {
  redirect(EMAIL_INBOX_PATH);
}
