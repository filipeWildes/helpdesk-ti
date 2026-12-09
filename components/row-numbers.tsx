"use client";

import { useEffect } from "react";

/**
 * Mantém a coluna "Nº" sempre em 1, 2, 3… de cima para baixo. Como a numeração é
 * refeita depois de qualquer mudança na tabela (inclusive a ordenação por outra
 * coluna), ela é a única coluna que não muda de ordem quando a lista é ordenada.
 */
export function RowNumbers() {
  useEffect(() => {
    const number = () => {
      for (const table of Array.from(document.querySelectorAll<HTMLTableElement>("main table"))) {
        const body = table.tBodies[0];
        if (!body) continue;
        let count = 0;
        for (const row of Array.from(body.rows)) {
          const cell = row.querySelector<HTMLElement>("[data-row-number]");
          if (!cell) continue;
          count += 1;
          const value = String(count);
          if (cell.textContent !== value) cell.textContent = value;
        }
      }
    };

    number();
    const observer = new MutationObserver(number);
    observer.observe(document.querySelector("main") ?? document.body, {
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, []);

  return null;
}
