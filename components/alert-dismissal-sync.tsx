"use client";

import { useEffect } from "react";
import { syncAlertDismissalsAction } from "@/lib/alert-actions";

/**
 * Ao abrir o painel, avisa o servidor quais avisos existem agora. A dispensa dos
 * que já foram resolvidos é esquecida, então a próxima ocorrência do mesmo aviso
 * volta a aparecer no quadro em vez de ficar escondida por um clique antigo.
 */
export function AlertDismissalSync({ keys }: { keys: string[] }) {
  // A lista vem em ordem estável do servidor; a assinatura evita repetir a
  // chamada a cada renderização da página.
  const signature = keys.join("|");

  useEffect(() => {
    void syncAlertDismissalsAction(signature ? signature.split("|") : []);
  }, [signature]);

  return null;
}
