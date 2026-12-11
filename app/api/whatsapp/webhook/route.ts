import { NextResponse } from "next/server";
import {
  saveWhatsappMessage,
  whatsappVerifyToken,
} from "@/lib/whatsapp";

/**
 * Endereço de retorno de chamada (webhook) do WhatsApp Cloud API da Meta.
 *
 * **GET** — verificação da URL: a Meta envia `hub.mode=subscribe`,
 * `hub.verify_token` e `hub.challenge`. Quando o token confere com o salvo em
 * Administração → Configurações → WhatsApp, o `hub.challenge` volta com status
 * 200; caso contrário, a resposta é 403.
 *
 * **POST** — entrega das mensagens: cada mensagem fica em `whatsapp_messages`
 * (número, nome do perfil, tipo e texto) e a rota responde 200 em seguida, como
 * a Meta exige. O corpo é sempre tratado como dado, nunca como instrução.
 */

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function text(body: string, status: number): NextResponse {
  return new NextResponse(body, {
    status,
    headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode") ?? "";
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  const expected = whatsappVerifyToken();

  if (mode === "subscribe" && expected && token === expected) {
    return text(challenge, 200);
  }

  return text("Verificação recusada", 403);
}

interface MetaMessage {
  from?: string;
  type?: string;
  text?: { body?: string };
  caption?: string;
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
}

interface MetaValue {
  contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
  messages?: MetaMessage[];
  statuses?: Array<{ status?: string }>;
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return text("Corpo inválido", 400);
  }

  const payload = body as { object?: string; entry?: Array<{ changes?: Array<{ value?: MetaValue }> }> };
  // Só eventos da conta WhatsApp Business são tratados; o resto é ignorado.
  if (payload?.object !== "whatsapp_business_account") {
    return text("Evento ignorado", 404);
  }

  const receivedAt = new Date().toISOString();
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      const names = new Map<string, string>();
      for (const contact of value.contacts ?? []) {
        const id = (contact.wa_id ?? "").trim();
        if (id) names.set(id, (contact.profile?.name ?? "").trim());
      }

      for (const message of value.messages ?? []) {
        const phone = (message.from ?? "").trim();
        const kind = (message.type ?? "text").trim();
        const content =
          message.text?.body ??
          message.caption ??
          message.button?.text ??
          message.interactive?.button_reply?.title ??
          message.interactive?.list_reply?.title ??
          "";

        saveWhatsappMessage({
          phone: phone || "—",
          name: names.get(phone) ?? "",
          kind,
          body: content,
          receivedAt,
        });
      }
    }
  }

  return text("EVENT_RECEIVED", 200);
}
