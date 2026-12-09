/**
 * Consultas dos relatórios gerenciais.
 *
 * Camada Model — ver ARQUITETURA.md.
 */

import { isOpen, resolutionSla, slaBreached } from "../sla";
import { STATUS_LABELS, type TicketListItem } from "../types";
import type { BranchOptions } from "./equipment";
import { listChannels, listPriorities } from "./catalog";
import { listTickets } from "./tickets";
import { type Breakdown, tally } from "./shared";

export interface ReportData {
  total: number;
  open: number;
  resolved: number;
  breachedOpen: number;
  compliance: number;
  avgFirstResponse: number | null;
  avgResolution: number | null;
  byStatus: Breakdown[];
  byPriority: Breakdown[];
  byCategory: Breakdown[];
  byTeam: Breakdown[];
  byChannel: Breakdown[];
  bySector: Breakdown[];
  byUser: Breakdown[];
  byEquipment: Breakdown[];
  tickets: TicketListItem[];
}

/**
 * Indicadores do período (em dias; 0 = todo o histórico) para a tela de relatórios.
 * O técnico recebe apenas os chamados das filiais pelas quais responde.
 */

export function getReport(days: number, options: BranchOptions = {}): ReportData {
  const all = listTickets({
    status: "todos",
    limit: 5000,
    order: "desc",
    branchIds: options.branchIds,
  });
  const cutoff = days > 0 ? Date.now() - days * 864e5 : 0;
  const tickets = cutoff
    ? all.filter((ticket) => new Date(ticket.created_at).getTime() >= cutoff)
    : all;
  const now = Date.now();
  const openTickets = tickets.filter(isOpen);
  const resolvedTickets = tickets.filter((ticket) => ticket.resolved_at || ticket.closed_at);
  const resolvedWithSla = resolvedTickets.filter((ticket) => ticket.due_resolution_at);
  const met = resolvedWithSla.filter((ticket) => resolutionSla(ticket, now) === "met").length;
  const priorityNames = new Map(listPriorities().map((option) => [option.slug, option.name]));
  const channelNames = new Map(listChannels().map((option) => [option.slug, option.name]));

  const average = (values: number[]): number | null =>
    values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;

  const firstResponse = tickets
    .filter((ticket) => ticket.first_response_at)
    .map(
      (ticket) =>
        (new Date(ticket.first_response_at as string).getTime() -
          new Date(ticket.created_at).getTime()) /
        60_000,
    );
  const resolution = resolvedTickets.map(
    (ticket) =>
      (new Date((ticket.resolved_at ?? ticket.closed_at) as string).getTime() -
        new Date(ticket.created_at).getTime()) /
      60_000,
  );

  return {
    total: tickets.length,
    open: openTickets.length,
    resolved: resolvedTickets.length,
    breachedOpen: openTickets.filter((ticket) => slaBreached(ticket, now)).length,
    compliance: resolvedWithSla.length ? Math.round((met / resolvedWithSla.length) * 100) : 0,
    avgFirstResponse: average(firstResponse),
    avgResolution: average(resolution),
    byStatus: tally(tickets.map((ticket) => STATUS_LABELS[ticket.status] ?? ticket.status)),
    byPriority: tally(tickets.map((ticket) => priorityNames.get(ticket.priority) ?? ticket.priority)),
    byCategory: tally(tickets.map((ticket) => ticket.category_name ?? "Não classificada")),
    byTeam: tally(tickets.map((ticket) => ticket.team_name ?? "Sem fila")),
    byChannel: tally(tickets.map((ticket) => channelNames.get(ticket.channel) ?? ticket.channel)),
    bySector: tally(tickets.map((ticket) => ticket.sector_name ?? "Sem setor")),
    byUser: tally(tickets.map((ticket) => ticket.requester_name)),
    byEquipment: tally(tickets.map((ticket) => ticket.equipment_name ?? "Sem equipamento")),
    tickets,
  };
}

/* ------------------------------------------------------------------ *
 * Insumos de impressão
 * ------------------------------------------------------------------ */

/** Impressoras são equipamentos da categoria "impressora". */
