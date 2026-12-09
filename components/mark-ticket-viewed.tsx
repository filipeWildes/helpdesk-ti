"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { markTicketViewedAction } from "@/lib/controllers/tickets";

/**
 * Marca a leitura só quando o detalhe é realmente montado no navegador.
 * Vale para todos os papéis: abrir o chamado encerra a faixa de nova mensagem
 * daquele chamado, mesmo sem clicar no botão da faixa.
 */
export function MarkTicketViewed({ ticketId }: { ticketId: number }) {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    void markTicketViewedAction(ticketId).then(() => {
      if (active) router.refresh();
    });
    return () => {
      active = false;
    };
  }, [ticketId, router]);

  return null;
}
