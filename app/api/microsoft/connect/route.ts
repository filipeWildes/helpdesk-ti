import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { startMicrosoftAuthorization } from "@/lib/microsoft";
import { AI_SETTINGS_PATH } from "@/lib/routes";

/**
 * Inicia o login da Microsoft em outra aba: o botão **Conectar conta Microsoft**
 * abre esta rota com `target="_blank"` e a Microsoft devolve a autorização para
 * a mesma aba nova (`/api/microsoft/callback`), sem trocar a tela atual.
 */
export async function GET(request: Request): Promise<Response> {
  const user = await requireUser();
  // Origem pública desta requisição, usada no endereço de retorno do login. Em
  // produção, o proxy precisa enviar `x-forwarded-host`/`x-forwarded-proto`.
  const store = await headers();
  const host = store.get("x-forwarded-host") ?? store.get("host") ?? "127.0.0.1:3001";
  const local = host.startsWith("127.0.0.1") || host.startsWith("localhost");
  const proto = store.get("x-forwarded-proto") ?? (local ? "http" : "https");
  const origin = `${proto}://${host}`;

  const result = startMicrosoftAuthorization(user.id, origin);
  if (!result.url) {
    const target = new URL(AI_SETTINGS_PATH, new URL(request.url).origin);
    target.searchParams.set("erro", "microsoft-config");
    return NextResponse.redirect(target);
  }

  return NextResponse.redirect(result.url);
}
