/**
 * Consultas dos painéis e preferências de layout.
 *
 * Camada Model — ver ARQUITETURA.md.
 */

import { getDb } from "../db";
import { branchScope } from "../branch-scope";
import { resolveDashboardLayout, type DashboardScope, type DashboardSection } from "../dashboard";
import { isOpen, resolutionSla, responseSla, slaBreached, ticketSlaSummary } from "../sla";
import {
  STATUS_LABELS,
  type DashboardWidgetPref,
  type PrintSupplyRow,
  type SupplyArea,
  type UserRow,
} from "../types";
import { listChannels, listPriorities } from "./catalog";
import { listEquipment } from "./equipment";
import { listPrintSupplies } from "./printing";
import { listTickets } from "./tickets";

import { type Breakdown, tally } from "./shared";

export interface DashboardData {
  total: number;
  finished: number;
  open: number;
  inProgress: number;
  waiting: number;
  unassigned: number;
  breached: number;
  atRisk: number;
  resolvedLast7: number;
  compliance: number;
  byStatus: Breakdown[];
  byPriority: Breakdown[];
  bySla: Breakdown[];
  byEquipment: Breakdown[];
  byUser: Breakdown[];
  bySector: Breakdown[];
  byCategory: Breakdown[];
  byTeam: Breakdown[];
  byChannel: Breakdown[];
}

export function getDashboard(user: UserRow): DashboardData {
  const requester = user.role === "solicitante";
  // Técnico: os indicadores refletem apenas as filiais pelas quais ele responde.
  const branchIds = branchScope(user) ?? undefined;
  const tickets = listTickets({
    requesterId: requester ? user.id : undefined,
    hideDeleted: requester,
    branchIds,
    limit: 2000,
  });
  const now = Date.now();
  const openTickets = tickets.filter(isOpen);
  const resolved = tickets.filter((t) => !isOpen(t) && (t.resolved_at ?? t.closed_at));
  const resolvedWithSla = resolved.filter((t) => t.due_resolution_at);

  const met = resolvedWithSla.filter((t) => resolutionSla(t, now) === "met").length;
  const priorityNames = new Map(listPriorities().map((option) => [option.slug, option.name]));
  const channelNames = new Map(listChannels().map((option) => [option.slug, option.name]));

  return {
    total: tickets.length,
    finished: resolved.length,
    open: tickets.filter((t) => t.status === "aberto").length,
    inProgress: tickets.filter((t) => t.status === "em_andamento").length,
    waiting: tickets.filter((t) => t.status === "aguardando").length,
    unassigned: openTickets.filter((t) => !t.assignee_id).length,
    breached: openTickets.filter((t) => slaBreached(t, now)).length,
    atRisk: openTickets.filter(
      (t) => responseSla(t, now) === "risk" || resolutionSla(t, now) === "risk",
    ).length,
    resolvedLast7: resolved.filter(
      (t) => now - new Date(t.resolved_at ?? t.closed_at ?? t.updated_at).getTime() < 7 * 864e5,
    ).length,
    compliance: resolvedWithSla.length ? Math.round((met / resolvedWithSla.length) * 100) : 0,
    byStatus: tally(tickets.map((t) => STATUS_LABELS[t.status] ?? t.status)),
    byPriority: tally(tickets.map((t) => priorityNames.get(t.priority) ?? t.priority)),
    bySla: tally(tickets.map((t) => ticketSlaSummary(t, now).label)),
    byEquipment: tally(tickets.map((t) => t.equipment_name ?? "Sem equipamento")),
    byUser: tally(tickets.map((t) => t.requester_name)),
    bySector: tally(tickets.map((t) => t.sector_name ?? "Sem setor")),
    byCategory: tally(tickets.map((t) => t.category_name ?? "Não classificada")),
    byTeam: tally(tickets.map((t) => t.team_name ?? "Sem fila")),
    byChannel: tally(tickets.map((t) => channelNames.get(t.channel) ?? t.channel)),
  };
}

export interface InventoryDashboard {
  equipmentTotal: number;
  equipmentInUse: number;
  equipmentMaintenance: number;
  equipmentDefective: number;
  equipmentByCategory: Breakdown[];
  suppliesTotal: number;
  stockTotal: number;
  lowStock: PrintSupplyRow[];
  consumed30: number;
}

/** Indicadores de inventário e estoque exibidos no painel principal. */

export function getInventoryDashboard(
  options: { branchIds?: number[]; area?: SupplyArea } = {},
): InventoryDashboard {
  const equipment = listEquipment(options);
  // Sem área definida o painel principal soma apenas os insumos de impressão.
  const supplies = listPrintSupplies({ ...options, area: options.area ?? "impressao" });
  const categoryLabels: Record<string, string> = {
    computador: "Computadores",
    smartphone: "Smartphones",
    monitor: "TVs e Monitores",
    rede: "Rede",
    impressora: "Impressoras",
    outro: "Outros",
  };
  const categoryCounts = new Map<string, number>();
  for (const item of equipment) {
    const label = categoryLabels[item.category] ?? "Outros";
    categoryCounts.set(label, (categoryCounts.get(label) ?? 0) + 1);
  }

  return {
    equipmentTotal: equipment.length,
    equipmentInUse: equipment.filter((item) => item.status === "em_uso").length,
    equipmentMaintenance: equipment.filter((item) => item.status === "manutencao").length,
    equipmentDefective: equipment.filter((item) => item.status === "defeito").length,
    equipmentByCategory: [
      "Computadores",
      "Smartphones",
      "TVs e Monitores",
      "Rede",
      "Impressoras",
      "Outros",
    ].map((label) => ({ label, value: categoryCounts.get(label) ?? 0 })),
    suppliesTotal: supplies.length,
    stockTotal: supplies.reduce((sum, supply) => sum + supply.stock, 0),
    lowStock: supplies.filter((supply) => supply.stock <= supply.min_stock),
    consumed30: supplies.reduce((sum, supply) => sum + supply.used_30d, 0),
  };
}

/** Layout salvo de um painel específico, já normalizado para o papel do usuário. */

export function getDashboardLayout(
  user: UserRow,
  scope: DashboardScope = "principal",
  section: DashboardSection = "dashboard",
): DashboardWidgetPref[] {
  const rows = getDb()
    .prepare(
      "SELECT widget_key, visible FROM dashboard_widgets WHERE user_id = ? AND scope = ? ORDER BY position",
    )
    .all(user.id, scope) as Array<{ widget_key: string; visible: number }>;
  const stored: DashboardWidgetPref[] = rows.map((row) => ({
    key: row.widget_key,
    visible: row.visible === 1,
  }));
  return resolveDashboardLayout(user.role, stored, scope, section);
}

/**
 * Campos do formulário na ordem definida. As opções das listas vêm de
 * `form_field_options` e são devolvidas como texto (uma por linha) para a interface.
 */

export function getTableColumnPrefs(userId: number): Record<string, Record<string, number>> {
  const rows = getDb()
    .prepare("SELECT table_key, widths FROM table_column_prefs WHERE user_id = ?")
    .all(userId) as Array<{ table_key: string; widths: string }>;

  const prefs: Record<string, Record<string, number>> = {};
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.widths) as Record<string, unknown>;
      const widths: Record<string, number> = {};
      for (const [key, value] of Object.entries(parsed)) {
        const px = Math.round(Number(value));
        if (Number.isFinite(px) && px >= 48 && px <= 900) widths[key] = px;
      }
      prefs[row.table_key] = widths;
    } catch {
      // Preferência inválida: a lista usa a largura automática.
    }
  }
  return prefs;
}

/**
 * Ordem e colunas ocultas salvas pelo usuário, por lista. A chave é a mesma das
 * larguras (`rota#posição da tabela`), então cada lista guarda a própria organização.
 */

export function getTableColumnLayouts(
  userId: number,
): Record<string, { order: string[]; hidden: string[]; unlocked: string[]; locked: string[] }> {
  const rows = getDb()
    .prepare("SELECT table_key, layout FROM table_column_prefs WHERE user_id = ?")
    .all(userId) as Array<{ table_key: string; layout: string }>;

  const layouts: Record<
    string,
    { order: string[]; hidden: string[]; unlocked: string[]; locked: string[] }
  > = {};
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.layout) as {
        order?: unknown;
        hidden?: unknown;
        unlocked?: unknown;
        locked?: unknown;
      };
      const keys = (value: unknown) =>
        Array.isArray(value)
          ? value.filter((item): item is string => typeof item === "string").slice(0, 120)
          : [];
      layouts[row.table_key] = {
        order: keys(parsed.order),
        hidden: keys(parsed.hidden),
        // Colunas fixas liberadas pelo usuário (padrão: todas bloqueadas).
        unlocked: keys(parsed.unlocked),
        // Colunas comuns que o usuário bloqueou: sempre visíveis e fora da ordenação.
        locked: keys(parsed.locked),
      };
    } catch {
      // Preferência inválida: a lista mantém a ordem original.
    }
  }
  return layouts;
}

export function countOpenTicketsByAssignee(): Array<{ name: string; total: number }> {
  return getDb()
    .prepare(
      `SELECT COALESCE(u.name, 'Sem responsável') AS name, COUNT(*) AS total
         FROM tickets t
         LEFT JOIN users u ON u.id = t.assignee_id
        WHERE t.status IN ('aberto','em_andamento','aguardando')
        GROUP BY COALESCE(u.name, 'Sem responsável')
        ORDER BY total DESC`,
    )
    .all() as unknown as Array<{ name: string; total: number }>;
}
