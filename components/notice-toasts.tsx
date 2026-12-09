"use client";

import { useEffect } from "react";

export interface NoticeToastAlert {
  key: string;
  title: string;
  description?: string;
  tone?: "info" | "warning" | "danger" | "purple";
}

const STORAGE_KEY = "helpdesk:notice-toasts:seen";

/**
 * Itens novos do quadro de avisos também viram quadros flutuantes. A primeira
 * visita grava a lista atual como base; a partir daí, só os avisos que ainda não
 * tinham aparecido são enviados para o mesmo componente de mensagens flutuantes.
 */
export function NoticeToastBridge({ alerts }: { alerts: NoticeToastAlert[] }) {
  useEffect(() => {
    if (!alerts.length) return;

    let seen: string[] | null = null;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      seen = stored ? (JSON.parse(stored) as string[]) : null;
    } catch {
      seen = null;
    }

    const current = alerts.map((alert) => alert.key);

    if (!seen) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
      } catch {
        // Sem armazenamento local, não repete os avisos já exibidos na sessão.
      }
      return;
    }

    const unseen = alerts.filter((alert) => !seen!.includes(alert.key));
    const seenNow = Array.from(new Set([...seen, ...current]));

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seenNow));
    } catch {
      // O aviso continua no quadro; só não será lembrado na próxima visita.
    }

    // Espera o FlashToasts registrar o ouvinte de eventos antes de anunciar.
    for (const alert of unseen) {
      const text = alert.description
        ? `${alert.title} — ${alert.description}`
        : alert.title;
      window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent("helpdesk-toast", {
            detail: {
              text,
              tone: alert.tone === "danger" || alert.tone === "warning" ? "error" : "info",
            },
          }),
        );
      }, 0);
    }
  }, [alerts]);

  return null;
}
