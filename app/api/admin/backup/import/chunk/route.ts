import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  MAX_PART_CHARS,
  MAX_PARTS,
  clearOldBackupUploads,
  saveBackupPart,
} from "@/lib/backup-upload";

export const dynamic = "force-dynamic";

/**
 * Recebe um pedaço do arquivo de backup. Cada pedaço fica pequeno (1 MB) para caber no
 * limite de 4,5 MB por requisição da Vercel.
 */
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
    return NextResponse.json({ error: "Pedaço inválido." }, { status: 400 });
  }

  const uploadId = typeof body.uploadId === "string" ? body.uploadId : "";
  const data = typeof body.data === "string" ? body.data : "";
  const part = Number(body.part);
  const total = Number(body.total);

  if (!/^[a-z0-9-]{8,64}$/i.test(uploadId)) {
    return NextResponse.json({ error: "Identificador do envio inválido." }, { status: 400 });
  }
  if (
    !Number.isInteger(part) ||
    !Number.isInteger(total) ||
    part < 0 ||
    total < 1 ||
    total > MAX_PARTS ||
    part >= total
  ) {
    return NextResponse.json({ error: "Pedaço fora da faixa." }, { status: 400 });
  }
  if (data.length > MAX_PART_CHARS) {
    return NextResponse.json({ error: "Pedaço grande demais." }, { status: 413 });
  }

  if (part === 0) clearOldBackupUploads();
  const received = saveBackupPart({ uploadId, part, total, data });
  return NextResponse.json({ received, total });
}
