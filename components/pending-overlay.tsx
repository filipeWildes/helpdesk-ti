"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Cartão de espera com a logo DBS.
 *
 * É desenhado em portal no `body` para ficar centralizado na janela mesmo quando o
 * formulário está dentro de um modal com rolagem própria (ou de um ancestral com
 * filtro/blur, que muda a referência de `position: fixed` e jogava o cartão para
 * fora da área visível).
 */
export function PendingOverlay({
  title,
  description,
  footnote = "Isso leva só alguns segundos.",
  className = "z-[80]",
}: {
  title: string;
  description?: string;
  footnote?: string;
  /** Nível da camada; o padrão fica acima de qualquer modal. */
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="presentation"
      className={`fixed inset-0 ${className} flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm`}
    >
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="my-auto flex w-full max-w-sm flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white px-6 py-8 text-center shadow-2xl"
      >
        <span className="relative mb-3 grid h-16 w-16 place-items-center">
          <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-indigo-600 border-t-transparent" />
          <img src="/brand/dbs-logo.png" alt="DBS" className="h-5 w-auto" />
        </span>
        <p className="text-base font-semibold text-slate-900">{title}</p>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{description}</p>
        ) : null}
        <div className="mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-indigo-100">
          <span className="block h-full w-1/3 animate-[slide_1.2s_ease-in-out_infinite] rounded-full bg-indigo-600" />
        </div>
        <p className="mt-3 text-xs text-slate-400">{footnote}</p>
      </div>
    </div>,
    document.body,
  );
}
