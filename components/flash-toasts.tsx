"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";

type ToastTone = "success" | "error" | "info";

interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

const TONE_STYLES: Record<ToastTone, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  error: "border-rose-200 bg-rose-50 text-rose-900",
  info: "border-indigo-200 bg-indigo-50 text-indigo-900",
};

const TONE_ICON: Record<ToastTone, "check" | "fechar" | "alerta"> = {
  success: "check",
  error: "alerta",
  info: "alerta",
};

function toneOf(element: Element): ToastTone {
  if (element.classList.contains("alert-inline-error")) return "error";
  if (element.classList.contains("alert-inline-success")) return "success";
  return "info";
}

/**
 * Mensagens de aviso em quadros flutuantes no canto superior direito: o conteúdo
 * inline deixa de disputar espaço com a página, some sozinho em um minuto e pode
 * ser fechado pelo X. Erros dentro de modais continuam no próprio formulário.
 */
export function FlashToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [mounted, setMounted] = useState(false);
  const counter = useRef(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const timers = new Map<number, number>();

    const addToast = (text: string, tone: ToastTone) => {
      const id = ++counter.current;
      setToasts((current) => [...current, { id, text, tone }]);
      const timer = window.setTimeout(() => {
        setToasts((current) => current.filter((item) => item.id !== id));
        timers.delete(id);
      }, 60_000);
      timers.set(id, timer);
    };

    const push = (element: Element) => {
      if (!(element instanceof HTMLElement)) return;
      if (element.closest('[role="dialog"], [role="presentation"]')) return;
      const text = element.textContent?.replace(/\s+/g, " ").trim();
      if (!text) return;
      // A mesma faixa pode ser reaproveitada no lugar com outro texto (volta de
      // uma ação com outra mensagem): nesse caso o quadro flutuante é atualizado.
      const already = element.dataset.flashToast === "1";
      if (already && element.dataset.flashToastText === text) return;

      element.dataset.flashToast = "1";
      element.dataset.flashToastText = text;
      element.style.display = "none";
      addToast(text, toneOf(element));
    };

    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: string; tone?: ToastTone }>).detail;
      if (!detail?.text) return;
      const tone: ToastTone =
        detail.tone === "success" || detail.tone === "error" || detail.tone === "info"
          ? detail.tone
          : "info";
      addToast(String(detail.text), tone);
    };
    window.addEventListener("helpdesk-toast", onToast);

    document.querySelectorAll(".alert-inline").forEach(push);

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        // Texto trocado dentro de uma faixa que já existe (sem recriar o nó).
        if (record.type === "characterData") {
          const alert = record.target.parentElement?.closest(".alert-inline");
          if (alert) push(alert);
          continue;
        }
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.classList.contains("alert-inline")) push(node);
          node.querySelectorAll?.(".alert-inline").forEach(push);
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("helpdesk-toast", onToast);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [mounted]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="pointer-events-none fixed right-4 top-4 z-[120] flex w-full max-w-sm flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border border-l-4 px-4 py-3 text-sm font-medium shadow-lg shadow-slate-900/10 ${TONE_STYLES[toast.tone]}`}
        >
          <Icon name={TONE_ICON[toast.tone]} className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 flex-1 leading-relaxed">{toast.text}</p>
          <button
            type="button"
            onClick={() =>
              setToasts((current) => current.filter((item) => item.id !== toast.id))
            }
            aria-label="Fechar mensagem"
            title="Fechar mensagem"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-black/5"
          >
            <Icon name="fechar" className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
