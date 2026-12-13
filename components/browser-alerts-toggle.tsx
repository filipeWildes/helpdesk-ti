"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icons";
import { BROWSER_ALERTS_KEY } from "./browser-notifications";

type State = "loading" | "unsupported" | "off" | "on" | "blocked";

/**
 * Liga e desliga o aviso de chamado novo no navegador.
 *
 * A permissão é pedida só no clique. O navegador guarda a decisão; se o usuário
 * bloqueou, o botão explica como liberar nas configurações do site.
 */
export function BrowserAlertsToggle() {
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    if (!("Notification" in window)) {
      setState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("blocked");
      return;
    }
    setState(
      Notification.permission === "granted" && localStorage.getItem(BROWSER_ALERTS_KEY) === "1"
        ? "on"
        : "off",
    );
  }, []);

  async function enable() {
    if (!("Notification" in window)) return;
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      localStorage.setItem(BROWSER_ALERTS_KEY, "1");
      setState("on");
    } catch {
      setState("off");
    }
  }

  function disable() {
    localStorage.setItem(BROWSER_ALERTS_KEY, "0");
    setState("off");
  }

  return (
    <div>
      <h2 className="font-bold text-slate-900">Avisos de chamado novo</h2>
      <p className="mt-1 text-xs text-slate-500">
        Com esta opção ligada, um chamado novo aparece como notificação do sistema quando esta aba
        estiver escondida. O navegador pede a permissão uma vez.
      </p>

      <p className="mt-3 text-sm font-medium text-slate-700" aria-live="polite">
        {state === "loading" ? "Conferindo a permissão…" : null}
        {state === "on" ? "Ligados neste navegador." : null}
        {state === "off" ? "Desligados neste navegador." : null}
        {state === "blocked"
          ? "Bloqueados pelo navegador. Libere as notificações nas configurações do site."
          : null}
        {state === "unsupported" ? "Este navegador não oferece notificações." : null}
      </p>

      {state === "on" ? (
        <button
          type="button"
          onClick={disable}
          className="mt-3 inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Icon name="fechar" className="h-4 w-4" />
          Desligar avisos
        </button>
      ) : state === "off" ? (
        <button
          type="button"
          onClick={enable}
          className="mt-3 inline-flex items-center gap-1.5 border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
        >
          <Icon name="alerta" className="h-4 w-4" />
          Ativar avisos
        </button>
      ) : null}
    </div>
  );
}
