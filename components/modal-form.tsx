"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";
import { cleanOriginPath } from "@/lib/return-path";
import { Icon, type IconName } from "./icons";
import { buttonPrimary, buttonSecondary } from "./ui";
import { useBodyScrollLock } from "./use-body-scroll-lock";
import { PendingOverlay } from "./pending-overlay";

const LINK_BUTTON =
  "inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500";

/** Permite que qualquer botão dentro do modal feche a janela. */
const ModalCloseContext = createContext<(() => void) | null>(null);

/**
 * Botão "Cancelar" para o rodapé do formulário, ao lado da ação principal.
 * Dentro de um ModalForm usa o fechamento do próprio modal; em outras janelas
 * recebe a função de fechar por prop.
 */
export function ModalCancel({
  onClose,
  className,
}: {
  onClose?: () => void;
  className?: string;
}) {
  const contextClose = useContext(ModalCloseContext);
  const close = onClose ?? contextClose;

  return (
    <button
      type="button"
      onClick={() => close?.()}
      className={className ?? buttonSecondary}
    >
      Cancelar
    </button>
  );
}

/**
 * Botão que abre um formulário (server action) em modal. O conteúdo é renderizado no
 * servidor e enviado como children; o modal cuida de abrir, fechar (X, Esc) e
 * limpar o `?editar=` da URL ao fechar. Clicar fora não fecha.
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
  triggerClass,
  iconOnly = false,
  triggerAttrs,
  closeHref,
  keepSearch = false,
  pendingMessage,
  size = "default",
  keepOpenOnSubmit = false,
  closeAction,
  closeFields,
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
  /** Substitui as classes do botão de abertura (para botões com cor própria). */
  triggerClass?: string;
  /** Mostra somente o ícone como botão (o texto vira título e rótulo acessível). */
  iconOnly?: boolean;
  /** Atributos extras no botão de abertura (ex.: marcar a linha da lista como clicável). */
  triggerAttrs?: Record<string, string>;
  /** Para onde voltar ao fechar/cancelar (ex.: a tela de rascunhos). */
  closeHref?: string;
  /**
   * Mantém a URL como está ao fechar. Usado em janelas sobrepostas a outra: o
   * `replaceState` padrão limparia o `?editar=` e fecharia o modal de baixo.
   */
  keepSearch?: boolean;
  /**
   * Quando informado, o envio do formulário troca o conteúdo do modal por uma
   * tela de espera, em vez de fechá-lo. O formulário (e o modal) sai da tela na
   * hora e o usuário vê o que está acontecendo até a próxima tela abrir.
   */
  pendingMessage?: { title: string; description?: string };
  /** `lg` abre a janela mais larga, para prévias e formulários com tabela. */
  size?: "default" | "lg";
  /**
   * Mantém a janela aberta durante o envio do formulário. Usado quando o próprio
   * formulário mostra a tela de espera (ex.: geração por IA) até a navegação.
   */
  keepOpenOnSubmit?: boolean;
  /** Ação executada ao fechar (X, Cancelar, Esc): usada para salvar o rascunho. */
  closeAction?: (formData: FormData) => void | Promise<void>;
  /** Campos enviados à `closeAction`. */
  closeFields?: Record<string, string | number>;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // A janela é desenhada no fim do <body>. Dentro da célula “Ações”, que é
  // `sticky` com z-index próprio, o modal ficaria atrás do cabeçalho da lista.
  const [mounted, setMounted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const router = useRouter();
  // Encerra a tela de espera assim que a URL muda, ou seja, quando a server
  // action termina e a próxima janela (ex.: confirmação do chamado) abre.
  const search = useSearchParams()?.toString() ?? "";
  const initialSearch = useRef(search);
  // Página onde o modal foi aberto. As ações usam esse caminho para devolver o
  // usuário ao lugar de origem, mesmo quando o modal nasceu em outra tela.
  const origin = useRef<string | null>(null);
  // Formulário oculto que roda ao fechar a janela (ex.: salvar rascunho de chamado).
  const closeFormRef = useRef<HTMLFormElement>(null);

  const rememberOrigin = () => {
    if (typeof window === "undefined" || origin.current) return;
    origin.current = cleanOriginPath(window.location.pathname + window.location.search);
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (defaultOpen) {
      rememberOrigin();
      setOpen(true);
    }
  }, [defaultOpen]);

  useEffect(() => {
    if (initialSearch.current === search) return;
    initialSearch.current = search;
    setWaiting(false);
    setOpen(false);
  }, [search]);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      // Esc não interrompe o envio em andamento.
      if (event.key === "Escape" && !waiting) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, waiting]);

  const close = () => {
    if (waiting) return;
    // Fechar a revisão de chamado guarda o rascunho em vez de descartá-lo.
    if (closeAction && closeFormRef.current) {
      closeFormRef.current.requestSubmit();
      return;
    }
    setOpen(false);
    if (closeHref) {
      router.push(closeHref);
      return;
    }
    // Evita que o modal reabra ao atualizar a página depois de um `?editar=`.
    if (!keepSearch && typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const baseTriggerClass =
    variant === "primary" ? buttonPrimary : variant === "secondary" ? buttonSecondary : LINK_BUTTON;

  return (
    <>
      {hideTrigger ? null : (
        <button
          type="button"
          {...triggerAttrs}
          onClick={() => {
            rememberOrigin();
            setOpen(true);
          }}
          aria-label={iconOnly ? label : undefined}
          title={iconOnly ? label : undefined}
          className={
            iconOnly ? triggerClassName : triggerClass ?? `${baseTriggerClass} ${triggerClassName}`.trim()
          }
        >
          <Icon
            name={icon}
            className={iconOnly ? "h-4 w-4" : variant === "link" ? "h-3.5 w-3.5" : "h-4 w-4"}
          />
          {iconOnly ? null : label}
        </button>
      )}

      {mounted
        ? createPortal(
            open && waiting && pendingMessage ? (
        <PendingOverlay
          title={pendingMessage.title}
          description={pendingMessage.description}
          className="z-[60]"
        />
      ) : open ? (
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`modal-panel my-auto flex max-h-[calc(100dvh-4rem)] w-full flex-col overflow-hidden whitespace-normal rounded-xl border border-slate-200 bg-white shadow-2xl ${
              size === "lg" ? "max-w-4xl" : "max-w-xl"
            }`}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="break-words text-lg font-semibold text-slate-900">{title}</h2>
                {description ? (
                  <p className="mt-1 break-words text-sm text-slate-500">{description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fechar"
                title="Fechar"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <Icon name="fechar" className="h-4 w-4" />
              </button>
            </div>
            <div
              className="modal-scroll min-h-0 flex-1 px-6 py-5"
              onSubmitCapture={(event) => {
                // Registra a página de origem no formulário enviado: a server
                // action usa esse caminho para voltar à tela onde o modal abriu.
                const form = event.target as HTMLFormElement | null;
                if (
                  form &&
                  form.tagName === "FORM" &&
                  !form.querySelector('input[name="return_path"]')
                ) {
                  const hidden = document.createElement("input");
                  hidden.type = "hidden";
                  hidden.name = "return_path";
                  hidden.value =
                    origin.current ??
                    cleanOriginPath(window.location.pathname + window.location.search);
                  form.appendChild(hidden);
                }
                // A tela de espera do próprio formulário assume o envio.
                if (keepOpenOnSubmit) return;
                // Reage depois que o navegador dispara o envio; fechar no próprio
                // evento desmonta o formulário e cancela a server action.
                window.setTimeout(() => {
                  if (pendingMessage) setWaiting(true);
                  else setOpen(false);
                }, 150);
              }}
            >
              {closeAction ? (
                <form ref={closeFormRef} action={closeAction} className="hidden">
                  {Object.entries(closeFields ?? {}).map(([name, value]) => (
                    <input key={name} type="hidden" name={name} value={value} />
                  ))}
                </form>
              ) : null}
              <ModalCloseContext.Provider value={close}>{children}</ModalCloseContext.Provider>
            </div>
          </div>
        </div>
            ) : null,
            document.body,
          )
        : null}
    </>
  );
}
