"use client";

import { useEffect, useRef } from "react";
import { ticketCode } from "@/lib/types";
import { LIVE_REFRESH_EVENT } from "./live-refresh";

/** Preferência guardada no navegador: “1” quando o usuário ativou os avisos. */
export const BROWSER_ALERTS_KEY = "hd_browser_alerts";

interface AlertItem {
  id: number;
  subject: string;
  priority: string;
  requester_name: string;
}

const PRIORITY_LABELS: Record<string, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};

/** O usuário ativou os avisos e o navegador deu a permissão. */
function alertsReady(): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  return Notification.permission === "granted" && localStorage.getItem(BROWSER_ALERTS_KEY) === "1";
}

/**
 * Aviso de chamado novo fora do painel.
 *
 * A lista de chamados novos vem do mesmo feed leve da faixa na tela
 * (`/api/notifications`); a diferença é que, com a aba escondida, o navegador
 * mostra uma notificação do sistema. É preciso ativar em Perfil: o navegador
 * pede a permissão uma vez. Sem permissão, nada é mostrado.
 */
export function BrowserNotifications({
  role,
  initialLastId = 0,
}: {
  role: "admin" | "agente" | "solicitante";
  initialLastId?: number;
}) {
  const lastId = useRef(initialLastId);

  useEffect(() => {
    if (role === "solicitante") return;
    if (!("Notification" in window)) return;
    let stopped = false;

    async function poll() {
      if (stopped) return;
      try {
        const response = await fetch(`/api/notifications?after=${lastId.current}`, {
          cache: "no-store",
        });
        if (response.status === 401) {
          stopped = true;
          window.removeEventListener(LIVE_REFRESH_EVENT, poll);
          return;
        }
        if (!response.ok) return;
        const data = (await response.json()) as { lastId?: number; items?: AlertItem[] };
        if (typeof data.lastId === "number") lastId.current = data.lastId;

        // Fora da aba e com permissão: o chamado novo vira notificação do sistema.
        if (!data.items?.length || !document.hidden || !alertsReady()) return;
        for (const item of data.items.slice(0, 3)) {
          const notification = new Notification(`Novo chamado ${ticketCode(item.id)}`, {
            body: `${item.subject}\n${item.requester_name} · ${
              PRIORITY_LABELS[item.priority] ?? item.priority
            }`,
            tag: `ticket-${item.id}`,
            icon: "/brand/dbs-logo.png",
          });
          notification.onclick = () => {
            window.focus();
            window.location.href = `/chamados/${item.id}`;
            notification.close();
          };
        }
      } catch {
        // Rede momentaneamente indisponível: a próxima atualização tenta de novo.
      }
    }

    void poll();
    window.addEventListener(LIVE_REFRESH_EVENT, poll);
    return () => {
      stopped = true;
      window.removeEventListener(LIVE_REFRESH_EVENT, poll);
    };
  }, [role]);

  return null;
}
