"use client";

import { useEffect } from "react";

/**
 * Encerra a sessão depois de 30 minutos sem atividade para quem não é o
 * administrador primário. O mesmo prazo é cobrado no servidor, em `getCurrentUser`;
 * isto só leva a tela para o login sem esperar o próximo clique.
 *
 * A atividade é compartilhada entre as abas abertas por `localStorage`: usar uma aba
 * reinicia o prazo das outras, e a aba que vence confere o valor antes de sair.
 */
const ACTIVITY_KEY = "hd_last_activity";

export function SessionIdleLogout({
  primary,
  minutes = 30,
}: {
  /** O administrador primário não é desconectado por inatividade. */
  primary: boolean;
  minutes?: number;
}) {
  useEffect(() => {
    if (primary) return;

    const limit = minutes * 60 * 1000;
    let timer = 0;
    let lastWrite = 0;

    const leave = async () => {
      const stored = Number(window.localStorage.getItem(ACTIVITY_KEY) ?? 0);
      if (stored && Date.now() - stored < limit) {
        arm(limit - (Date.now() - stored));
        return;
      }
      try {
        await fetch("/api/session/logout", { method: "POST" });
      } finally {
        window.location.href = "/login";
      }
    };

    const arm = (delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(leave, Math.max(delay, 1000));
    };

    const touch = () => {
      const now = Date.now();
      if (now - lastWrite < 30_000) return;
      lastWrite = now;
      window.localStorage.setItem(ACTIVITY_KEY, String(now));
      arm(limit);
    };

    const events = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"] as const;
    for (const event of events) window.addEventListener(event, touch, { passive: true });

    const onStorage = (event: StorageEvent) => {
      if (event.key !== ACTIVITY_KEY) return;
      const stored = Number(event.newValue ?? 0);
      if (stored) arm(limit - (Date.now() - stored));
    };
    window.addEventListener("storage", onStorage);

    touch();
    arm(limit);

    return () => {
      window.clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, touch);
      window.removeEventListener("storage", onStorage);
    };
  }, [primary, minutes]);

  return null;
}
