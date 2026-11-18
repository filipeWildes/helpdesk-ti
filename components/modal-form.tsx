"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { buttonPrimary, buttonSecondary } from "./ui";

const LINK_BUTTON =
  "inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500";

/**
 * Botão que abre um formulário (server action) em modal. O conteúdo é renderizado no
 * servidor e enviado como children; o modal cuida de abrir, fechar (X, Esc, fundo) e
 * limpar o `?editar=` da URL ao fechar.
 */
export function ModalForm({
  label,
  title,
  description,
  icon = "novo",
  variant = "primary",
  defaultOpen = false,
  hideTrigger = false,
  triggerClassName = "",
  children,
}: {
  label: string;
  title: string;
  description?: string;
  icon?: IconName;
  variant?: "primary" | "secondary" | "link";
  defaultOpen?: boolean;
  hideTrigger?: boolean;
  triggerClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    // Evita que o modal reabra ao atualizar a página depois de um `?editar=`.
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const triggerClass =
    variant === "primary" ? buttonPrimary : variant === "secondary" ? buttonSecondary : LINK_BUTTON;

  return (
    <>
      {hideTrigger ? null : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`${triggerClass} ${triggerClassName}`.trim()}
        >
          <Icon name={icon} className={variant === "link" ? "h-3.5 w-3.5" : "h-4 w-4"} />
          {label}
        </button>
      )}

      {open ? (
        <div
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="modal-panel my-6 flex max-h-[calc(100dvh-3rem)] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
                {description ? (
                  <p className="mt-1 text-sm text-slate-500">{description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fechar"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <Icon name="fechar" className="h-4 w-4" />
              </button>
            </div>
            <div
              className="min-h-0 flex-1 overflow-y-auto px-6 py-5"
              onSubmitCapture={() => {
                // Fecha depois que o navegador dispara o envio; fechar no próprio
                // evento desmonta o formulário e cancela a server action.
                window.setTimeout(() => setOpen(false), 150);
              }}
            >
              {children}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
