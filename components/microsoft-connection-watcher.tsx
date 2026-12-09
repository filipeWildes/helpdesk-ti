"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Enquanto a conta Microsoft não está vinculada, consulta o status a cada 5 s e
 * atualiza a tela sozinho quando o login termina na outra aba. Fica fora do
 * modal para o selo da lista e a configuração mudarem sem recarregar a página.
 */
export function MicrosoftConnectionWatcher({ connected }: { connected: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (connected) return;
    let stopped = false;
    let timer = 0;

    const check = async () => {
      try {
        const response = await fetch("/api/microsoft/status", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { connected?: boolean };
        if (!stopped && data.connected) {
          stopped = true;
          window.clearInterval(timer);
          router.refresh();
        }
      } catch {
        // Sem rede no momento: a próxima consulta tenta de novo.
      }
    };

    timer = window.setInterval(check, 5000);
    void check();

    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [connected, router]);

  return null;
}
