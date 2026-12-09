import { NextResponse, type NextRequest } from "next/server";
import { logActivity } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth";
import { restoreBackup, type BackupPayload } from "@/lib/backup";
import { notifyLiveChange } from "@/lib/live";

export const dynamic = "force-dynamic";

const MAX_BACKUP_BYTES = 150 * 1024 * 1024;

/** Redireciona com Location relativo para funcionar atrás do proxy de preview. */
function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { location: path } });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return redirectTo("/login");
  if (user.role !== "admin") return redirectTo("/chamados");

  try {
    const form = await request.formData();
    const file = form.get("backup");
    if (!(file instanceof File) || file.size === 0) {
      return redirectTo("/admin/backup?erro=arquivo");
    }
    if (file.size > MAX_BACKUP_BYTES) {
      return redirectTo("/admin/backup?erro=tamanho");
    }

    const payload = JSON.parse(await file.text()) as BackupPayload;
    const result = await restoreBackup(payload);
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
    return redirectTo(`/admin/backup?restaurado=1&arquivos=${result.uploads}`);
  } catch {
    return redirectTo("/admin/backup?erro=invalido");
  }
}
