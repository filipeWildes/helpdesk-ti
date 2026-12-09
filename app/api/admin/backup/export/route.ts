import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth";
import { createBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  // Sem `?arquivos=1` o arquivo leva só o banco: na Vercel a requisição de restauração
  // não pode passar de 4,5 MB.
  const includeFiles = new URL(request.url).searchParams.get("arquivos") === "1";
  const backup = await createBackup({ includeFiles });
  logActivity({
    kind: "sistema",
    action: "Exportação de backup",
    summary: `${user.name} exportou o backup do sistema`,
    detail: `Arquivo JSON com as tabelas do banco e o log geral (${backup.activityLogs} registros de log)${
      includeFiles ? " e os arquivos enviados" : ", sem os arquivos enviados"
    }.`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });
  // Data e hora no nome do arquivo facilitam identificar o momento do backup.
  const stamp = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  const fileName = `helpdesk-backup-${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(
    stamp.getDate(),
  )}_${pad(stamp.getHours())}-${pad(stamp.getMinutes())}-${pad(stamp.getSeconds())}.json`;
  return new NextResponse(JSON.stringify(backup), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${fileName}"`,
      "cache-control": "no-store",
    },
  });
}
