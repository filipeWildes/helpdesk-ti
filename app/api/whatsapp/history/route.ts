import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { whatsappMessageHistory } from "@/lib/whatsapp";

/**
 * Conversa do dia de uma entrada da caixa de entrada do WhatsApp, usada pela
 * janela de leitura aberta no clique da mensagem. Só devolve entrada do próprio
 * usuário e da origem `whatsapp`.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Sessão encerrada." }, { status: 401 });
  }

  const id = Number(new URL(request.url).searchParams.get("id") ?? 0);
  if (!Number.isFinite(id) || id <= 0) {
    return Response.json({ error: "Entrada inválida." }, { status: 400 });
  }

  const row = getDb()
    .prepare(
      "SELECT external_id, source FROM microsoft_intake_items WHERE id = ? AND user_id = ?",
    )
    .get(id, user.id) as { external_id: string; source: string } | undefined;

  if (!row || row.source !== "whatsapp") {
    return Response.json({ error: "Entrada não encontrada." }, { status: 404 });
  }

  return Response.json(whatsappMessageHistory(row.external_id), {
    headers: { "Cache-Control": "no-store" },
  });
}
