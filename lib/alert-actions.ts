"use server";

import { redirect } from "next/navigation";
import { clearResolvedDismissals, dismissAlert } from "./alert-dismissal";

/** Server action: registra a dispensa da faixa apenas para a sessão atual. */
export async function dismissAlertAction(key: string): Promise<void> {
  await dismissAlert(key);
}

/**
 * Server action: limpa a dispensa dos avisos que já foram resolvidos. O painel
 * chama ao abrir, então, quando um aviso volta a acontecer, ele reaparece.
 */
export async function syncAlertDismissalsAction(keys: string[]): Promise<void> {
  await clearResolvedDismissals(keys);
}

/**
 * Dispensa a faixa e só então navega. Como o cookie é gravado antes do
 * redirecionamento, a página de destino já é renderizada sem a faixa.
 */
export async function dismissAlertAndGoAction(formData: FormData): Promise<void> {
  const key = String(formData.get("alert_key") ?? "");
  const requested = String(formData.get("href") ?? "/chamados");
  // Só aceita caminhos internos, evitando redirecionamentos abertos.
  const href = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/chamados";
  await dismissAlert(key);
  redirect(href);
}
