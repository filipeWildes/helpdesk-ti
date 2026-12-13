import type { ReactNode } from "react";

/**
 * Legenda recolhível de um cartão, no mesmo padrão do catálogo do Painel 2
 * (`<details>` aberto, que fecha no clique). O texto começa visível; recolher
 * deixa só a linha “Legenda” na tela.
 */
export function CollapsibleNote({
  children,
  title = "Legenda",
}: {
  children: ReactNode;
  title?: string;
}) {
  return (
    <details open className="mt-1">
      <summary className="w-fit cursor-pointer select-none text-xs font-semibold text-slate-500 transition hover:text-slate-700">
        {title}
      </summary>
      <div className="mt-1 text-xs text-slate-500">{children}</div>
    </details>
  );
}
