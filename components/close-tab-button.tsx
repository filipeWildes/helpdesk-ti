"use client";

/** Fecha a aba do retorno do login; se o navegador bloquear, o usuário fecha no X. */
export function CloseTabButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.close()} className={className}>
      Fechar esta aba
    </button>
  );
}
