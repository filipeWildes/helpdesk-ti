import type { TicketRow } from "./types";

export type SlaState = "met" | "breached" | "pending" | "risk" | "none";

/**
 * Situação de SLA de um chamado.
 * - met: prazo cumprido
 * - breached: prazo estourado
 * - risk: ainda em aberto e faltando menos de 60 minutos
 * - pending: em aberto, com folga
 */
export function responseSla(ticket: TicketRow, now = Date.now()): SlaState {
  if (!ticket.due_response_at) return "none";
  const due = new Date(ticket.due_response_at).getTime();
  if (ticket.first_response_at) {
    return new Date(ticket.first_response_at).getTime() <= due ? "met" : "breached";
  }
  if (now > due) return "breached";
  if (due - now <= 60 * 60 * 1000) return "risk";
  return "pending";
}

export function resolutionSla(ticket: TicketRow, now = Date.now()): SlaState {
  if (!ticket.due_resolution_at) return "none";
  const due = new Date(ticket.due_resolution_at).getTime();
  const finished = ticket.closed_at ?? ticket.resolved_at;
  if (finished) {
    return new Date(finished).getTime() <= due ? "met" : "breached";
  }
  if (now > due) return "breached";
  if (due - now <= 2 * 60 * 60 * 1000) return "risk";
  return "pending";
}

export function isOpen(ticket: TicketRow): boolean {
  return ticket.status !== "resolvido" && ticket.status !== "excluido";
}

export function slaBreached(ticket: TicketRow, now = Date.now()): boolean {
  return responseSla(ticket, now) === "breached" || resolutionSla(ticket, now) === "breached";
}

export function minutesUntil(value: string, now = Date.now()): number {
  return Math.round((new Date(value).getTime() - now) / 60_000);
}

/** Resumo de SLA exibido nas listas: o pior estado entre resposta e solução. */
export function ticketSlaSummary(
  ticket: TicketRow,
  now = Date.now(),
): { state: SlaState; label: string } {
  if (!ticket.due_response_at && !ticket.due_resolution_at) {
    return { state: "none", label: "Sem SLA" };
  }
  if (!isOpen(ticket)) {
    const state = resolutionSla(ticket, now);
    return { state, label: state === "met" ? "Cumprido" : "Violado" };
  }
  const states = [responseSla(ticket, now), resolutionSla(ticket, now)];
  if (states.includes("breached")) return { state: "breached", label: "Violado" };
  if (states.includes("risk")) return { state: "risk", label: "Em risco" };
  return { state: "pending", label: "No prazo" };
}
