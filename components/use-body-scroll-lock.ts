"use client";

import { useEffect } from "react";

/**
 * Trava a rolagem do fundo enquanto houver uma janela aberta.
 *
 * O contador é necessário porque as janelas se sobrepõem (ex.: editor de foto
 * dentro do modal de equipamento). Sem ele, ao fechar a janela de cima a
 * rolagem era liberada e, na sequência, a de baixo gravava "hidden" de novo —
 * deixando a página sem barra de rolagem até um F5.
 */
let locks = 0;
let previousOverflow = "";

export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (locks === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    locks += 1;
    return () => {
      locks = Math.max(0, locks - 1);
      if (locks === 0) document.body.style.overflow = previousOverflow;
    };
  }, [active]);
}
