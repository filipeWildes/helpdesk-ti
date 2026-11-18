"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * Volta para a página anterior no histórico do navegador. Quando não há histórico
 * (link aberto direto, por exemplo), usa a rota de fallback informada.
 */
export function BackLink({
  fallback,
  className,
  children,
}: {
  fallback: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallback);
      }}
      className={className}
    >
      {children}
    </button>
  );
}
