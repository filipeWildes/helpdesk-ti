import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { restoreBackup, type BackupPayload } from "@/lib/backup";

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
    const result = restoreBackup(payload);
    return redirectTo(`/admin/backup?restaurado=1&arquivos=${result.uploads}`);
  } catch {
    return redirectTo("/admin/backup?erro=invalido");
  }
}
