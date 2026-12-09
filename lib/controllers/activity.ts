"use server";

/**
 * Ações do log geral do sistema.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "../auth";
import { getDb } from "../db";
import { logActivity } from "../activity";

const LOG_PATH = "/admin/logs";

/**
 * Limpa o log geral. Exclusivo do administrador primário (a conta que acompanha
 * o sistema); o evento da própria limpeza fica registrado no log.
 */
export async function clearActivityLogAction(): Promise<void> {
  const user = await requireUser();
  if (user.role !== "admin" || user.is_primary !== 1) {
    redirect(`${LOG_PATH}?erro=permissao`);
  }

  const db = getDb();
  const total = (
    db.prepare("SELECT COUNT(*) AS total FROM activity_logs").get() as { total: number }
  ).total;

  db.prepare("DELETE FROM activity_logs").run();

  logActivity({
    kind: "sistema",
    action: "Limpeza do log",
    summary: `Log geral limpo · ${total} evento(s) removido(s)`,
    detail: `Limpeza executada pelo administrador primário ${user.name}.`,
    actorId: user.id,
    actorName: user.name,
  });

  revalidatePath(LOG_PATH);
  redirect(`${LOG_PATH}?ok=limpo`);
}
