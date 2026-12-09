import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { microsoftConnection } from "@/lib/microsoft";

/** Status do vínculo Microsoft do usuário logado, sem cache (a tela consulta). */
export async function GET(): Promise<Response> {
  const user = await requireUser();
  const connection = microsoftConnection(user.id);

  return NextResponse.json(
    {
      connected: connection.connected,
      account: connection.accountEmail || connection.accountName || null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
