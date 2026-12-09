"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Aviso local para os outros componentes de que o servidor mandou atualizar. */
export const LIVE_REFRESH_EVENT = "helpdesk:refresh";

/**
 * Mantém uma única conexão aberta com `/api/live` e aguarda o comando de
 * atualização do servidor. Nada é consultado em intervalo: quando o comando
 * chega, a tela atual é revalidada uma vez.
 */
export function LiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    let source: EventSource | undefined;
    let retry: number | undefined;
    let attempts = 0;
    let stopped = false;

    function refresh() {
      window.dispatchEvent(new Event(LIVE_REFRESH_EVENT));
      router.refresh();
    }

    function connect() {
      if (stopped) return;
      source = new EventSource("/api/live");

      source.addEventListener("ready", () => {
        const reconnected = attempts > 0;
        attempts = 0;
        // Ao reconectar (rede caiu, aba voltou de suspensão) recarrega para não
        // perder o que mudou enquanto a conexão estava fora.
        if (reconnected) refresh();
      });

      source.addEventListener("refresh", refresh);

      source.addEventListener("error", () => {
        source?.close();
        source = undefined;
        if (stopped) return;
        attempts += 1;
        retry = window.setTimeout(connect, Math.min(30_000, 2_000 * attempts));
      });
    }

    function reconnectNow() {
      if (stopped || source) return;
      connect();
      refresh();
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") reconnectNow();
    }

    connect();
    window.addEventListener("online", reconnectNow);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stopped = true;
      if (retry) window.clearTimeout(retry);
      source?.close();
      window.removeEventListener("online", reconnectNow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router]);

  return null;
}
