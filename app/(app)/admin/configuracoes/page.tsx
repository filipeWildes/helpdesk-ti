import { redirect } from "next/navigation";

/** Configurações é apenas a raiz da cascata do menu: abre em I.A. */
export default async function SettingsPage() {
  redirect("/admin/configuracoes/ia");
}
