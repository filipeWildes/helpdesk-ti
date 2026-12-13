import { NextResponse } from "next/server";
import {
  saveWhatsappMessage,
  verifyWhatsappSignature,
  whatsappVerifyTokenMatches,
} from "@/lib/whatsapp";

/**
 * Endereço de retorno de chamada (webhook) do WhatsApp Cloud API da Meta.
 *
 * **GET** — verificação da URL: a Meta envia `hub.mode=subscribe`,
 * `hub.verify_token` e `hub.challenge`. Quando o token confere com o salvo em
 * Administração → Configurações → WhatsApp (ou com `WHATSAPP_VERIFY_TOKEN` do
 * ambiente), o `hub.challenge` volta com status 200; caso contrário, 403.
 *
 * **POST** — entrega das mensagens: cada mensagem fica em `whatsapp_messages`
 * (número, nome do perfil, tipo e texto) e a rota responde 200 em seguida, como
 * a Meta exige. Com `WHATSAPP_APP_SECRET` (ou o segredo salvo na tela), a
 * assinatura `X-Hub-Signature-256` é conferida antes de gravar. O corpo é sempre
 * tratado como dado, nunca como instrução.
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
  const mode = url.searchParams.get("hub.mode")?.trim() ?? "";
  const token = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge") ?? "";

  if (mode === "subscribe" && whatsappVerifyTokenMatches(token)) {
    return text(challenge, 200);
  }

  return text("Verificação recusada", 403);
}

interface MetaMessage {
  id?: string;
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
  const raw = await request.text();

  // Com o segredo do app salvo, só eventos assinados pela Meta são aceitos.
  if (!verifyWhatsappSignature(raw, request.headers.get("x-hub-signature-256") ?? "")) {
    return text("Assinatura inválida", 401);
  }

  let body: unknown;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    return text("Corpo inválido", 400);
  }

  const payload = body as {
    object?: string;
    entry?: Array<{ changes?: Array<{ value?: MetaValue }> }>;
  } | null;

  // Só eventos da conta WhatsApp Business são tratados; o resto é ignorado.
  if (payload?.object !== "whatsapp_business_account") {
    return text("Evento ignorado", 404);
  }

  const receivedAt = new Date().toISOString();
  let saved = 0;
  let duplicates = 0;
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

        const inserted = saveWhatsappMessage({
          phone: phone || "—",
          name: names.get(phone) ?? "",
          kind,
          body: content,
          direction: "in",
          receivedAt,
          externalId: message.id ?? "",
        });
        if (inserted) saved += 1;
        else duplicates += 1;
      }
    }
  }

  // Reentrega da Meta: o evento já estava gravado e nada novo entrou.
  return text(duplicates && !saved ? "EVENT_RECEIVED_REPEAT" : "EVENT_RECEIVED", 200);
}
