"use client";

import { useEffect } from "react";
import { markTicketViewedAction } from "@/lib/actions";

/** Marca a leitura só quando o detalhe é realmente montado no navegador. */
export function MarkTicketViewed({ ticketId }: { ticketId: number }) {
  useEffect(() => {
    void markTicketViewedAction(ticketId);
  }, [ticketId]);

  return null;
}
