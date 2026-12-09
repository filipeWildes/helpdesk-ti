/**
 * Dados do Painel 2: quadros salvos pelo usuário e os valores de cada informação
 * disponível no catálogo.
 *
 * Camada Model — ver ARQUITETURA.md.
 */

import { ACTIVITY_KINDS, listActivityLogs } from "../activity";
import { branchScope } from "../branch-scope";
import { getDb } from "../db";
import {
  dashboardMetric,
  dashboardMetricsForRole,
  metricGroupsFor,
  type DashboardBlockKind,
  type DashboardBlockRow,
  type DashboardBlockSpan,
  type DashboardMetric,
  type MetricShape,
} from "../dashboard-blocks";
import { isOpen, resolutionSla, responseSla, slaBreached, ticketSlaSummary } from "../sla";
import {
  STATUS_LABELS,
  equipmentStatusLabel,
  formatDateTime,
  supplyAreaLabel,
  supplyCategoryLabel,
  type UserRow,
} from "../types";
import { listChannels, listPriorities } from "./catalog";
import { listEquipment } from "./equipment";
import { isEffectiveMovement, listPrintSupplies, listSupplyMovements } from "./printing";
import { tally, type Breakdown } from "./shared";
import { listTickets } from "./tickets";

export interface DashboardSeriesPoint {
  label: string;
  value: number;
}

export interface DashboardTableRow {
  cells: string[];
}

export interface DashboardMetricValue {
  metric: string;
  value: number;
  items: Breakdown[];
  series: DashboardSeriesPoint[];
  columns: string[];
  rows: DashboardTableRow[];
  note: string;
}

export interface DashboardBlockView {
  id: number;
  title: string;
  kind: DashboardBlockKind;
  metric: string;
  /** Informações do quadro; o gráfico de barras aceita mais de uma. */
  metrics: string[];
  metricLabel: string;
  metricDescription: string;
  unit: string;
  shape: MetricShape;
  position: number;
  span: DashboardBlockSpan;
  target: number;
  data: DashboardMetricValue | null;
}

const EQUIPMENT_CATEGORY_LABELS: Record<string, string> = {
  computador: "Computadores",
  smartphone: "Smartphones",
  monitor: "TVs e Monitores",
  rede: "Rede",
  impressora: "Impressoras",
  outro: "Outros",
};

function blank(metric: string): DashboardMetricValue {
  return { metric, value: 0, items: [], series: [], columns: [], rows: [], note: "" };
}

function lastDays(count: number): string[] {
  const days: string[] = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    days.push(new Date(Date.now() - index * 864e5).toISOString().slice(0, 10));
  }
  return days;
}

function dayLabel(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

function dailySeries(dates: string[], days: string[]): DashboardSeriesPoint[] {
  const counts = new Map<string, number>();
  for (const date of dates) {
    const day = (date ?? "").slice(0, 10);
    if (!day) continue;
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return days.map((day) => ({ label: dayLabel(day), value: counts.get(day) ?? 0 }));
}

function kindLabel(value: string): string {
  return ACTIVITY_KINDS.find((kind) => kind.value === value)?.label ?? value;
}

/** Quadros do usuário, na ordem em que aparecem no painel. */
export function listDashboardBlocks(userId: number): DashboardBlockRow[] {
  const rows = getDb()
    .prepare("SELECT * FROM dashboard_blocks WHERE user_id = ? ORDER BY position, id")
    .all(userId) as unknown as DashboardBlockRow[];
  return rows.map((row) => ({
    ...row,
    span: (row.span === 2 || row.span === 3 ? row.span : 1) as DashboardBlockSpan,
  }));
}

/**
 * Calcula, uma única vez por página, o valor de cada informação liberada para o
 * papel do usuário. O recorte de filial do técnico vale para chamados,
 * equipamentos e insumos; o solicitante vê apenas os próprios chamados.
 */
export function getDashboardMetricValues(user: UserRow): Record<string, DashboardMetricValue> {
  const values: Record<string, DashboardMetricValue> = {};
  const groups = new Set(metricGroupsFor(user.role));
  const scope = branchScope(user) ?? undefined;
  const days = lastDays(14);

  const setNumber = (key: string, value: number, note = "") => {
    values[key] = { ...blank(key), value, note };
  };
  const setItems = (key: string, items: Breakdown[], note = "") => {
    values[key] = {
      ...blank(key),
      items: items.filter((item) => item.value > 0).slice(0, 10),
      note,
    };
  };
  const setSeries = (key: string, series: DashboardSeriesPoint[], note = "") => {
    values[key] = { ...blank(key), series, note };
  };
  const setTable = (
    key: string,
    columns: string[],
    rows: DashboardTableRow[],
    note = "",
  ) => {
    values[key] = { ...blank(key), columns, rows, note };
  };

  if (groups.has("Chamados")) {
    const requester = user.role === "solicitante";
    const tickets = listTickets({
      requesterId: requester ? user.id : undefined,
      hideDeleted: requester,
      branchIds: scope,
      limit: 2000,
    });
    const now = Date.now();
    const openTickets = tickets.filter(isOpen);
    const resolved = tickets.filter((ticket) => !isOpen(ticket) && (ticket.resolved_at ?? ticket.closed_at));
    const resolvedWithSla = resolved.filter((ticket) => ticket.due_resolution_at);
    const met = resolvedWithSla.filter((ticket) => resolutionSla(ticket, now) === "met").length;
    const priorityNames = new Map(listPriorities().map((option) => [option.slug, option.name]));
    const channelNames = new Map(listChannels().map((option) => [option.slug, option.name]));

    setNumber("chamados_total", tickets.length);
    setNumber(
      "chamados_abertos",
      tickets.filter((ticket) => ["aberto", "em_andamento", "aguardando"].includes(ticket.status))
        .length,
    );
    setNumber(
      "chamados_andamento",
      tickets.filter((ticket) => ticket.status === "em_andamento").length,
    );
    setNumber(
      "chamados_aguardando",
      tickets.filter((ticket) => ticket.status === "aguardando").length,
    );
    setNumber("chamados_sem_responsavel", openTickets.filter((ticket) => !ticket.assignee_id).length);
    setNumber("chamados_sla_violado", openTickets.filter((ticket) => slaBreached(ticket, now)).length);
    setNumber(
      "chamados_sla_risco",
      openTickets.filter(
        (ticket) => responseSla(ticket, now) === "risk" || resolutionSla(ticket, now) === "risk",
      ).length,
    );
    setNumber(
      "chamados_sla_cumprimento",
      resolvedWithSla.length ? Math.round((met / resolvedWithSla.length) * 100) : 0,
    );
    setNumber(
      "chamados_resolvidos_7d",
      resolved.filter(
        (ticket) =>
          now - new Date(ticket.resolved_at ?? ticket.closed_at ?? ticket.updated_at).getTime() <
          7 * 864e5,
      ).length,
    );

    setItems(
      "chamados_por_status",
      tally(tickets.map((ticket) => STATUS_LABELS[ticket.status] ?? ticket.status)),
    );
    setItems(
      "chamados_por_prioridade",
      tally(tickets.map((ticket) => priorityNames.get(ticket.priority) ?? ticket.priority)),
    );
    setItems(
      "chamados_por_sla",
      tally(tickets.map((ticket) => ticketSlaSummary(ticket, now).label)),
    );
    setItems("chamados_por_setor", tally(tickets.map((ticket) => ticket.sector_name ?? "Sem setor")));
    setItems(
      "chamados_por_categoria",
      tally(tickets.map((ticket) => ticket.category_name ?? "Não classificada")),
    );
    setItems("chamados_por_fila", tally(tickets.map((ticket) => ticket.team_name ?? "Sem fila")));
    setItems(
      "chamados_por_canal",
      tally(tickets.map((ticket) => channelNames.get(ticket.channel) ?? ticket.channel)),
    );
    setItems("chamados_por_solicitante", tally(tickets.map((ticket) => ticket.requester_name)));
    setItems(
      "chamados_por_responsavel",
      tally(tickets.map((ticket) => ticket.assignee_name ?? "Sem responsável")),
    );
    setItems(
      "chamados_por_equipamento",
      tally(tickets.map((ticket) => ticket.equipment_name ?? "Sem equipamento")),
    );
    setSeries(
      "chamados_criados_por_dia",
      dailySeries(tickets.map((ticket) => ticket.created_at), days),
    );
    setSeries(
      "chamados_resolvidos_por_dia",
      dailySeries(
        resolved.map((ticket) => ticket.resolved_at ?? ticket.closed_at ?? ticket.updated_at),
        days,
      ),
    );
  }

  if (groups.has("Equipamentos")) {
    const equipment = listEquipment({ branchIds: scope });
    const total = equipment.length;
    const maintenance = equipment.filter((item) => item.status === "manutencao").length;
    const defective = equipment.filter((item) => item.status === "defeito").length;

    setNumber("equipamentos_total", total);
    setNumber("equipamentos_em_uso", equipment.filter((item) => item.status === "em_uso").length);
    setNumber("equipamentos_livres", equipment.filter((item) => item.status === "livre").length);
    setNumber("equipamentos_manutencao", maintenance);
    setNumber("equipamentos_defeito", defective);
    setNumber("equipamentos_descartados", equipment.filter((item) => item.status === "descartado").length);
    setNumber("equipamentos_sem_responsavel", equipment.filter((item) => !item.user_id).length);
    setNumber(
      "equipamentos_atencao_percentual",
      total ? Math.round(((maintenance + defective) / total) * 100) : 0,
    );

    setItems(
      "equipamentos_por_categoria",
      tally(equipment.map((item) => EQUIPMENT_CATEGORY_LABELS[item.category] ?? "Outros")),
    );
    setItems(
      "equipamentos_por_status",
      tally(equipment.map((item) => equipmentStatusLabel(item.status))),
    );
    setItems(
      "equipamentos_por_setor",
      tally(equipment.map((item) => item.sector_name ?? "Sem setor")),
    );
    setItems("equipamentos_por_tipo", tally(equipment.map((item) => item.type || "Não informado")));
    setItems(
      "equipamentos_por_filial",
      tally(equipment.map((item) => item.branch_name ?? "Sem filial")),
    );
  }

  if (groups.has("Insumos")) {
    const supplies = [
      ...listPrintSupplies({ branchIds: scope, area: "impressao" }),
      ...listPrintSupplies({ branchIds: scope, area: "informatica" }),
    ];
    const movements30 = listSupplyMovements({ days: 30, limit: 5000, branchIds: scope }).filter(
      isEffectiveMovement,
    );
    const movements14 = listSupplyMovements({ days: 14, limit: 5000, branchIds: scope }).filter(
      isEffectiveMovement,
    );
    const lowStock = supplies.filter((supply) => supply.stock <= supply.min_stock);
    const entries30 = movements30
      .filter((movement) => movement.kind === "entrada")
      .reduce((sum, movement) => sum + movement.quantity, 0);
    const exits30 = movements30
      .filter((movement) => movement.kind === "saida")
      .reduce((sum, movement) => sum + movement.quantity, 0);

    setNumber("insumos_total", supplies.length);
    setNumber(
      "insumos_saldo",
      supplies.reduce((sum, supply) => sum + supply.stock, 0),
    );
    setNumber("insumos_abaixo_minimo", lowStock.length);
    setNumber(
      "insumos_consumo_30d",
      supplies.reduce((sum, supply) => sum + supply.used_30d, 0),
    );
    setNumber("insumos_entradas_30d", entries30);
    setNumber("insumos_saidas_30d", exits30);

    setItems(
      "insumos_por_categoria",
      tally(supplies.map((supply) => supplyCategoryLabel(supply.category))),
    );
    setItems(
      "insumos_por_area",
      tally(supplies.map((supply) => supplyAreaLabel(supply.area))),
    );
    setItems(
      "insumos_por_filial",
      tally(supplies.map((supply) => supply.branch_name ?? "Sem filial")),
    );
    setItems(
      "insumos_top_consumo",
      supplies
        .filter((supply) => supply.used_30d > 0)
        .sort((a, b) => b.used_30d - a.used_30d)
        .slice(0, 10)
        .map((supply) => ({ label: supply.name, value: supply.used_30d })),
    );
    setItems("insumos_movimentos_tipo", [
      { label: "Entradas", value: entries30 },
      { label: "Saídas", value: exits30 },
    ]);
    setSeries(
      "insumos_movimentos_por_dia",
      dailySeries(movements14.map((movement) => movement.moved_at ?? movement.created_at), days),
    );
    setTable(
      "insumos_reposicao",
      ["Item", "Saldo", "Mínimo", "Área"],
      lowStock.slice(0, 15).map((supply) => ({
        cells: [
          supply.name,
          `${supply.stock} ${supply.unit}`,
          `${supply.min_stock} ${supply.unit}`,
          supplyAreaLabel(supply.area),
        ],
      })),
      lowStock.length ? `${lowStock.length} item(ns) no mínimo` : "Todos os insumos acima do mínimo",
    );
  }

  if (groups.has("Atividades")) {
    const db = getDb();
    const count = (sql: string, ...params: string[]) =>
      Number((db.prepare(sql).get(...params) as { total: number } | undefined)?.total ?? 0);
    const cutoff7 = new Date(Date.now() - 7 * 864e5).toISOString();

    setNumber("atividades_total", count("SELECT COUNT(*) AS total FROM activity_logs"));
    setNumber(
      "atividades_7d",
      count("SELECT COUNT(*) AS total FROM activity_logs WHERE created_at >= ?", cutoff7),
    );
    setItems(
      "atividades_por_tipo",
      tally(
        (
          db
            .prepare(
              "SELECT kind, COUNT(*) AS total FROM activity_logs GROUP BY kind ORDER BY total DESC",
            )
            .all() as Array<{ kind: string; total: number }>
        ).map((row) => kindLabel(row.kind)),
      ),
    );

    const activityDays = days;
    const seriesRows = db
      .prepare(
        "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS total FROM activity_logs WHERE created_at >= ? GROUP BY day",
      )
      .all(activityDays[0]) as Array<{ day: string; total: number }>;
    const byDay = new Map(seriesRows.map((row) => [row.day, Number(row.total)]));
    setSeries(
      "atividades_por_dia",
      activityDays.map((day) => ({ label: dayLabel(day), value: byDay.get(day) ?? 0 })),
    );

    setTable(
      "atividades_recentes",
      ["Data", "Tipo", "Resumo", "Autor"],
      listActivityLogs({ limit: 10 }).map((log) => ({
        cells: [
          formatDateTime(log.created_at),
          kindLabel(log.kind),
          log.summary.length > 120 ? `${log.summary.slice(0, 120)}…` : log.summary,
          log.actor_name || "—",
        ],
      })),
    );
  }

  return values;
}

/** Quadros já resolvidos para a interface (dados calculados no servidor). */
export function listDashboardBlockViews(user: UserRow): DashboardBlockView[] {
  const blocks = listDashboardBlocks(user.id);
  if (!blocks.length) return [];

  const allowed = new Set(dashboardMetricsForRole(user.role).map((metric) => metric.key));
  const values = getDashboardMetricValues(user);

  return blocks.flatMap((block) => {
    // O gráfico de barras guarda uma ou mais informações separadas por vírgula.
    const keys = block.metric.split(",").map((key) => key.trim()).filter(Boolean);
    const metrics = keys
      .map((key) => dashboardMetric(key))
      .filter((metric): metric is DashboardMetric => Boolean(metric));
    const allowedMetrics = metrics.filter((metric) => allowed.has(metric.key));
    if (!allowedMetrics.length) return [];
    const primary = allowedMetrics[0];
    let data = values[primary.key] ?? null;
    if (allowedMetrics.length > 1 && data) {
      // Cada informação vira uma barra, com o próprio valor.
      data = {
        ...data,
        metric: block.metric,
        items: allowedMetrics.map((metric) => {
          const source = values[metric.key];
          // Indicadores usam o valor; listas e séries entram pela soma do período.
          const points = source?.items.length ? source.items : (source?.series ?? []);
          const total = points.reduce((sum, point) => sum + point.value, 0);
          return { label: metric.label, value: source?.value || total };
        }),
        note: `${allowedMetrics.length} informações comparadas`,
      };
    }
    return [
      {
        id: block.id,
        title: block.title,
        kind: block.kind,
        metric: block.metric,
        metrics: allowedMetrics.map((metric) => metric.key),
        metricLabel: allowedMetrics.map((metric) => metric.label).join(" · "),
        metricDescription: allowedMetrics.map((metric) => metric.description).join(" "),
        unit: primary.unit,
        shape: primary.shape,
        position: block.position,
        span: block.span,
        target: block.target,
        data,
      },
    ];
  });
}
