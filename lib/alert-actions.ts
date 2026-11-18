"use server";

import { dismissAlert } from "./alert-dismissal";

/** Server action: registra a dispensa da faixa apenas para a sessão atual. */
export async function dismissAlertAction(key: string): Promise<void> {
  await dismissAlert(key);
}
