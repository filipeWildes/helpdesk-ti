"use client";

import { useEffect } from "react";

/** Elementos que continuam com o comportamento próprio, sem abrir a edição da linha. */
const INTERACTIVE =
  "button, a, input, select, textarea, label, summary, [role='button'], [role='link'], [role='dialog'], [role='presentation'], [role='status'], [data-no-row-click]";

/**
 * Deixa a linha inteira das listas clicável, sem mudar cada tabela em componente cliente:
 * - `data-edit-row` → aciona o botão principal da própria linha (`data-edit-trigger`);
 * - `data-row-link` → segue o link da própria linha (`data-row-link-target`).
 *
 * Cliques em botões, links, campos, seleção de texto e cliques com teclas modificadoras
 * mantêm o comportamento normal.
 */
export function ClickableRows() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      // Não atrapalha quem está selecionando texto para copiar.
      if (window.getSelection()?.toString()) return;

      const target = event.target as HTMLElement | null;
      if (!target || target.closest(INTERACTIVE)) return;

      const row = target.closest<HTMLElement>("tr[data-edit-row], tr[data-row-link]");
      if (!row) return;

      row
        .querySelector<HTMLElement>("[data-edit-trigger], a[data-row-link-target]")
        ?.click();
    }

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
