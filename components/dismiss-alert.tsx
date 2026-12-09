"use client";

import { useRef, useTransition } from "react";
import { dismissAlertAction } from "@/lib/alert-actions";
import { Icon } from "./icons";

/**
 * Oculta a faixa imediatamente e registra a dispensa no servidor, válida
 * apenas para a sessão de login atual.
 */
export function DismissAlertButton({
  alertKey,
  className = "bg-white/15 text-white hover:bg-white/25",
}: {
  alertKey: string;
  className?: string;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [, startTransition] = useTransition();

  function hideBanner() {
    // Funciona tanto nas faixas antigas (`role="alert"`) quanto nas linhas do
    // quadro de avisos, que se identificam por `data-alert-row`.
    const banner =
      ref.current?.closest<HTMLElement>("[data-alert-row]") ??
      ref.current?.closest<HTMLElement>('[role="alert"]');
    if (banner) banner.style.display = "none";
  }

  return (
    <button
      ref={ref}
      type="button"
      title="Dispensar alerta"
      aria-label="Dispensar alerta"
      onClick={(event) => {
        event.stopPropagation();
        hideBanner();
        startTransition(() => {
          void dismissAlertAction(alertKey);
        });
      }}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition ${className}`}
    >
      <Icon name="fechar" className="h-4 w-4" />
    </button>
  );
}
