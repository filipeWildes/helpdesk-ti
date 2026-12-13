import { getCurrentUser, destroySession } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

/**
 * Logout chamado pelo navegador quando a sessão fica 30 minutos sem atividade.
 * O servidor já recusa o token; esta rota apaga a linha da sessão e registra a saída.
 */
export async function POST() {
  const user = await getCurrentUser();
  if (user) {
    logActivity({
      kind: "sessao",
      action: "Logout",
      summary: `${user.name} saiu do sistema por inatividade`,
      actorId: user.id,
      actorName: user.name,
      userId: user.id,
      userName: user.name,
    });
  }
  await destroySession();
  return Response.json({ ok: true });
}
