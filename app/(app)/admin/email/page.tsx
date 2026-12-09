import { redirect } from "next/navigation";

/** A aba E-mail abre em Novo e-mail; as caixas e as configurações ficam na cascata. */
export default async function EmailPage() {
  redirect("/admin/email/novo");
}
