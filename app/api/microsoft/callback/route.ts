import { NextResponse } from "next/server";
import { completeMicrosoftAuthorization } from "@/lib/microsoft";

/**
 * Retorno do login da Microsoft (OAuth 2.0). Este endereço precisa estar
 * cadastrado no Entra ID do aplicativo como URI de redirecionamento:
 * `https://seu-site/api/microsoft/callback`.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const refusal = (
    url.searchParams.get("error_description") ??
    url.searchParams.get("error") ??
    ""
  )
    .replace(/\s+/g, " ")
    .trim();

  const result = await completeMicrosoftAuthorization(
    url.searchParams.get("state") ?? "",
    url.searchParams.get("code") ?? "",
    refusal,
  );

  // Página simples na própria aba: avisa que já está logado e pede para fechar.
  // O redirecionamento é relativo de propósito: atrás de um proxy/túnel o host
  // interno é `localhost:3000`, e uma URL absoluta montada com ele deixaria a
  // aba sem resposta. O navegador resolve o caminho no endereço público pelo
  // qual o login voltou.
  const params = new URLSearchParams();
  if (result.ok) {
    params.set("ok", "1");
  } else {
    params.set("motivo", result.error.slice(0, 180));
  }

  return new NextResponse(null, {
    status: 307,
    headers: {
      Location: `/microsoft/conectado?${params.toString()}`,
      "Cache-Control": "no-store",
    },
  });
}
