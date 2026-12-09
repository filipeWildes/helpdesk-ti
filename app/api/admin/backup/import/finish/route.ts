import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { SESSION_COOKIE, getCurrentUser } from "@/lib/auth";
import { clearBackupUpload, restoreFromUpload } from "@/lib/backup-upload";
import { getDb } from "@/lib/db";
import { notifyLiveChange } from "@/lib/live";

export const dynamic = "force-dynamic";

const SESSION_DAYS = 7;

/**
 * A restauração troca a tabela de sessões pelo conteúdo do arquivo, então a sessão de
 * quem restaurou some. Aqui ela volta, para a pessoa não ser jogada na tela de login.
 */
async function keepSession(userId: number): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return;
  const db = getDb();
  const user = db.prepare("SELECT id FROM users WHERE id = ? AND active = 1").get(userId) as
    | { id: number }
    | undefined;
  if (!user) return;
  db.prepare("INSERT OR REPLACE INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
    token,
    user.id,
    new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString(),
  );
}

/** Junta os pedaços enviados e restaura o banco. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sessão expirada. Entre de novo." }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json(
      { error: "Apenas administradores restauram backup." },
      { status: 403 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }
  const uploadId = typeof body.uploadId === "string" ? body.uploadId : "";
  if (!/^[a-z0-9-]{8,64}$/i.test(uploadId)) {
    return NextResponse.json({ error: "Identificador do envio inválido." }, { status: 400 });
  }

  try {
    const result = await restoreFromUpload(uploadId);
    await keepSession(user.id);
    // O log também vem do arquivo; o registro da importação entra depois da troca.
    logActivity({
      kind: "sistema",
      action: "Importação de backup",
      summary: `${user.name} restaurou um backup do sistema`,
      detail: `Arquivo validado e aplicado · arquivos enviados restaurados: ${result.uploads} · banco e log substituídos pelo conteúdo do backup.`,
      actorId: user.id,
      actorName: user.name,
      userId: user.id,
      userName: user.name,
    });
    // O banco inteiro mudou: todas as telas abertas precisam recarregar.
    notifyLiveChange("restauração");
    return NextResponse.json({ ok: true, uploads: result.uploads });
  } catch (error) {
    clearBackupUpload(uploadId);
    const detail = error instanceof Error ? error.message : "Falha ao restaurar o backup.";
    return NextResponse.json(
      { error: `Não foi possível restaurar: ${detail.slice(0, 200)}` },
      { status: 400 },
    );
  }
}
