"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { dismissAlertAction } from "@/lib/alert-actions";

/**
 * Link da faixa de alerta: antes de navegar, registra a dispensa no servidor.
 * Como a dispensa é guardada por sessão, a faixa deixa de aparecer em todas as
 * telas que mostram aquela categoria de alerta.
 */
export function AlertActionLink({
  href,
  alertKey,
  className,
  children,
}: {
  href: string;
  alertKey: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  return (
    <Link
      href={href}
      aria-busy={busy}
      onClick={async (event) => {
        event.preventDefault();
        setBusy(true);
        const banner = event.currentTarget.closest<HTMLElement>('[role="alert"]');
        try {
          await dismissAlertAction(alertKey);
        } finally {
          if (banner) banner.style.display = "none";
          startTransition(() => router.push(href));
          setBusy(false);
        }
      }}
      className={className}
    >
      {children}
    </Link>
  );
}
