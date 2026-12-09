"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Icon, type IconName } from "../icons";
import { PendingOverlay } from "../pending-overlay";

/**
 * Botão de envio de um formulário de e-mail com a tela de espera da IA.
 *
 * Enquanto a server action roda (geração do corpo, nova geração, envio), a tela
 * mostra o mesmo cartão de carregamento usado na abertura de chamado, para a
 * espera longa não parecer travamento.
 */
export function PendingSubmit({
  className,
  icon,
  children,
  pending,
  title = "Isso leva só alguns segundos.",
  formAction,
  iconOnly = false,
  label,
}: {
  className: string;
  icon?: IconName;
  children?: ReactNode;
  /** Texto do cartão de espera; sem ele o botão não abre a tela de carregamento. */
  pending?: { title: string; description?: string };
  title?: string;
  /** Ação alternativa para o mesmo formulário (ex.: regerar com IA). */
  formAction?: (formData: FormData) => void | Promise<void>;
  /** Mostra somente o ícone; `label` vira o texto acessível e a dica do botão. */
  iconOnly?: boolean;
  label?: string;
}) {
  const { pending: isPending } = useFormStatus();
  const [clicked, setClicked] = useState(false);

  useEffect(() => {
    if (isPending || !clicked) return;
    const timer = setTimeout(() => setClicked(false), 800);
    return () => clearTimeout(timer);
  }, [isPending, clicked]);

  const showOverlay = Boolean(pending) && isPending && clicked;

  return (
    <>
      <button
        type="submit"
        formAction={formAction}
        className={className}
        disabled={isPending}
        onClick={() => setClicked(true)}
        title={iconOnly ? label : undefined}
        aria-label={iconOnly ? label : undefined}
      >
        {icon ? <Icon name={icon} className="h-4 w-4" /> : null}
        {iconOnly ? null : children}
      </button>

      {showOverlay && pending ? (
        <PendingOverlay title={pending.title} description={pending.description} footnote={title} />
      ) : null}
    </>
  );
}

