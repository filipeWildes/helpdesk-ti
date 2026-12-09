import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { liveVersion, subscribeLive } from "@/lib/live";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Comentário periódico apenas para manter a conexão viva atrás de proxies. */
const HEARTBEAT_MS = 25_000;

/**
 * Comando único de atualização (Server-Sent Events). O navegador mantém uma
 * conexão aberta e o servidor só escreve nela quando algum dado muda, em vez de
 * o cliente consultar os endpoints em intervalos.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let unsubscribe: (() => void) | undefined;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const send = (event: string, data: unknown) => {
        write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      send("ready", { version: liveVersion() });
      unsubscribe = subscribeLive((change) => send("refresh", change));
      heartbeat = setInterval(() => write(": keep-alive\n\n"), HEARTBEAT_MS);

      request.signal.addEventListener(
        "abort",
        () => {
          if (closed) return;
          closed = true;
          if (heartbeat) clearInterval(heartbeat);
          unsubscribe?.();
          try {
            controller.close();
          } catch {
            // A conexão já havia sido encerrada pelo navegador.
          }
        },
        { once: true },
      );
    },
    cancel() {
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
