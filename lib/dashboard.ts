import type { DashboardWidgetPref, Role } from "./types";

export type DashboardScope = "principal" | "chamados" | "equipamentos" | "insumos" | "informatica";
export type DashboardSection = "dashboard" | "summary" | "alerts";

export const DASHBOARD_SCOPES: DashboardScope[] = [
  "principal",
  "chamados",
  "equipamentos",
  "insumos",
  "informatica",
];

export interface DashboardWidget {
  key: string;
  title: string;
  hint: string;
}

const ALERT_WIDGETS: Record<string, DashboardWidget> = {
  "unread-tickets": {
    key: "unread-tickets",
    title: "Chamados não visualizados",
    hint: "Faixa de chamados aguardando a primeira leitura da equipe",
  },
  "equipment-attention": {
    key: "equipment-attention",
    title: "Equipamentos em manutenção ou com defeito",
    hint: "Faixa de equipamentos aguardando reparo ou diagnóstico",
  },
  "low-stock": {
    key: "low-stock",
    title: "Insumos abaixo do mínimo",
    hint: "Faixa de itens que precisam de reposição",
  },
};

const SUMMARY_WIDGETS: Record<string, DashboardWidget> = {
  summaryUnread: {
    key: "summaryUnread",
    title: "Não visualizados",
    hint: "Chamados aguardando a primeira leitura da equipe",
  },
  summaryOpen: {
    key: "summaryOpen",
    title: "Chamados em aberto",
    hint: "Triagem, andamento e aguardando solicitante",
  },
  summaryUnassigned: {
    key: "summaryUnassigned",
    title: "Sem responsável",
    hint: "Chamados que precisam de atribuição",
  },
  summaryBreached: {
    key: "summaryBreached",
    title: "SLA violado",
    hint: "Prazos estourados e chamados em risco",
  },
  summaryCompliance: {
    key: "summaryCompliance",
    title: "Cumprimento de SLA",
    hint: "Percentual de prazos cumpridos",
  },
  summaryResolved: {
    key: "summaryResolved",
    title: "Resolvidos em 7 dias",
    hint: "Chamados concluídos recentemente",
  },
  summaryEquipmentTotal: {
    key: "summaryEquipmentTotal",
    title: "Total no inventário",
    hint: "Todos os equipamentos cadastrados",
  },
  summaryEquipmentComputers: {
    key: "summaryEquipmentComputers",
    title: "Computadores",
    hint: "Notebooks e desktops do parque",
  },
  summaryEquipmentSmartphones: {
    key: "summaryEquipmentSmartphones",
    title: "Smartphones",
    hint: "Celulares e tablets do inventário",
  },
  summaryEquipmentOthers: {
    key: "summaryEquipmentOthers",
    title: "Impressoras e outros",
    hint: "Demais itens do inventário",
  },
  summaryEquipmentAttention: {
    key: "summaryEquipmentAttention",
    title: "Manutenção / defeito",
    hint: "Equipamentos aguardando reparo",
  },
  summarySupplies: {
    key: "summarySupplies",
    title: "Insumos cadastrados",
    hint: "Total de itens no estoque",
  },
  summarySuppliesLow: {
    key: "summarySuppliesLow",
    title: "Abaixo do mínimo",
    hint: "Itens que precisam de reposição",
  },
  summarySuppliesExits: {
    key: "summarySuppliesExits",
    title: "Saídas em 30 dias",
    hint: "Consumo registrado no período",
  },
  summarySuppliesBalance: {
    key: "summarySuppliesBalance",
    title: "Saldo em estoque",
    hint: "Somatório das entradas e saídas",
  },
};

const WIDGETS: Record<string, DashboardWidget> = {
  status: { key: "status", title: "Por status", hint: "Situação atual dos chamados" },
  priority: { key: "priority", title: "Por prioridade", hint: "Distribuição por urgência" },
  sla: { key: "sla", title: "Por SLA", hint: "Prazos cumpridos, em risco e violados" },
  equipment: {
    key: "equipment",
    title: "Por equipamento",
    hint: "Itens do inventário com mais chamados",
  },
  user: { key: "user", title: "Por usuário", hint: "Solicitantes com mais chamados" },
  sector: { key: "sector", title: "Por setor", hint: "Volume por área da empresa" },
  category: { key: "category", title: "Por categoria", hint: "Assuntos mais recorrentes" },
  team: { key: "team", title: "Por fila", hint: "Chamados por equipe responsável" },
  channel: { key: "channel", title: "Por canal", hint: "Como o chamado chegou" },
  equipmentCategory: {
    key: "equipmentCategory",
    title: "Inventário por categoria",
    hint: "Computadores, smartphones, impressoras e outros",
  },
  supplyStock: {
    key: "supplyStock",
    title: "Insumos de impressão",
    hint: "Estoque, consumo e itens para repor",
  },
  equipmentStatus: {
    key: "equipmentStatus",
    title: "Situação do inventário",
    hint: "Distribuição dos equipamentos por situação",
  },
  equipmentSector: {
    key: "equipmentSector",
    title: "Equipamentos por setor",
    hint: "Distribuição do parque entre as áreas",
  },
  equipmentType: {
    key: "equipmentType",
    title: "Tipos de equipamento",
    hint: "Perfil técnico do inventário",
  },
  supplyCategory: {
    key: "supplyCategory",
    title: "Saídas por categoria",
    hint: "Consumo dos insumos nos últimos 30 dias",
  },
  supplyPrinter: {
    key: "supplyPrinter",
    title: "Consumo por impressora",
    hint: "Saídas vinculadas a cada equipamento",
  },
  supplyMonthly: {
    key: "supplyMonthly",
    title: "Movimentações por mês",
    hint: "Entradas e saídas ao longo do histórico",
  },
  supplyBalance: {
    key: "supplyBalance",
    title: "Saldo por insumo",
    hint: "Posição atual do estoque",
  },
};

// SLA é informação restrita aos administradores, por isso o quadro só entra na ordem deles.
const SOLICITANTE_ORDER = ["status", "priority", "equipment"];
const AGENTE_ORDER = [
  "status",
  "priority",
  "user",
  "sector",
  "equipment",
  "category",
  "team",
  "channel",
  "equipmentCategory",
  "supplyStock",
];
const ADMIN_ORDER = [
  "status",
  "priority",
  "sla",
  "user",
  "sector",
  "equipment",
  "category",
  "team",
  "channel",
  "equipmentCategory",
  "supplyStock",
];
const TICKET_KEYS = new Set([
  "status",
  "priority",
  "sla",
  "user",
  "sector",
  "equipment",
  "category",
  "team",
  "channel",
]);
const EQUIPMENT_ORDER = [
  "equipmentStatus",
  "equipmentCategory",
  "equipmentSector",
  "equipmentType",
];
const SUPPLY_ORDER = [
  "supplyStock",
  "supplyCategory",
  "supplyPrinter",
  "supplyMonthly",
  "supplyBalance",
];

// Insumos de informática usam os mesmos quadros, sem o consumo por impressora.
const INFO_SUPPLY_ORDER = ["supplyStock", "supplyCategory", "supplyMonthly", "supplyBalance"];

/** Títulos próprios da informática para os quadros compartilhados. */
const INFO_WIDGET_TITLES: Record<string, { title: string; hint: string }> = {
  supplyStock: {
    title: "Insumos de informática",
    hint: "Estoque, consumo e itens para repor",
  },
  supplyCategory: {
    title: "Saídas por categoria",
    hint: "Consumo dos insumos de informática nos últimos 30 dias",
  },
  supplyMonthly: {
    title: "Movimentações por mês",
    hint: "Entradas e saídas do estoque de informática",
  },
  supplyBalance: {
    title: "Saldo por insumo",
    hint: "Posição atual do estoque de informática",
  },
};

function withSupplyScopeTitles(
  widgets: DashboardWidget[],
  scope: DashboardScope,
): DashboardWidget[] {
  if (scope !== "informatica") return widgets;
  return widgets.map((widget) => ({ ...widget, ...(INFO_WIDGET_TITLES[widget.key] ?? {}) }));
}

const PRINCIPAL_SUMMARY_ADMIN = [
  "summaryOpen",
  "summaryUnassigned",
  "summaryBreached",
  "summaryCompliance",
  "summaryEquipmentTotal",
  "summaryEquipmentAttention",
  "summarySupplies",
  "summarySuppliesLow",
];
const PRINCIPAL_SUMMARY_AGENTE = PRINCIPAL_SUMMARY_ADMIN.filter(
  (key) => key !== "summaryBreached" && key !== "summaryCompliance",
);
const PRINCIPAL_SUMMARY_SOLICITANTE = ["summaryOpen", "summaryUnassigned"];
const CHAMADOS_SUMMARY_ADMIN = [
  "summaryUnread",
  "summaryOpen",
  "summaryUnassigned",
  "summaryBreached",
];
const CHAMADOS_SUMMARY_AGENTE = [
  "summaryUnread",
  "summaryOpen",
  "summaryUnassigned",
  "summaryResolved",
];
const EQUIPMENT_SUMMARY = [
  "summaryEquipmentTotal",
  "summaryEquipmentComputers",
  "summaryEquipmentSmartphones",
  "summaryEquipmentOthers",
];
const SUPPLY_SUMMARY = [
  "summarySupplies",
  "summarySuppliesLow",
  "summarySuppliesExits",
  "summarySuppliesBalance",
];

/** Faixas de alerta disponíveis para o papel e o painel, na ordem padrão. */
export function dashboardAlertWidgets(
  role: Role,
  scope: DashboardScope = "principal",
): DashboardWidget[] {
  if (role === "solicitante" || scope === "chamados") return [];
  if (scope === "equipamentos") return [ALERT_WIDGETS["equipment-attention"]];
  if (scope === "insumos" || scope === "informatica") return [ALERT_WIDGETS["low-stock"]];
  return [
    ALERT_WIDGETS["unread-tickets"],
    ALERT_WIDGETS["equipment-attention"],
    ALERT_WIDGETS["low-stock"],
  ];
}

/** Resumos disponíveis para o papel e o painel, na ordem padrão. */
export function dashboardSummaryWidgets(
  role: Role,
  scope: DashboardScope = "principal",
): DashboardWidget[] {
  let order: string[];
  if (scope === "equipamentos") order = EQUIPMENT_SUMMARY;
  else if (scope === "insumos" || scope === "informatica") order = SUPPLY_SUMMARY;
  else if (scope === "chamados") {
    order = role === "admin" ? CHAMADOS_SUMMARY_ADMIN : CHAMADOS_SUMMARY_AGENTE;
  } else if (role === "admin") order = PRINCIPAL_SUMMARY_ADMIN;
  else if (role === "solicitante") order = PRINCIPAL_SUMMARY_SOLICITANTE;
  else order = PRINCIPAL_SUMMARY_AGENTE;
  return order.map((key) => SUMMARY_WIDGETS[key]);
}

/** Quadros disponíveis para o papel e o painel, na ordem padrão. */
export function dashboardWidgets(
  role: Role,
  scope: DashboardScope = "principal",
): DashboardWidget[] {
  if (scope === "equipamentos") return EQUIPMENT_ORDER.map((key) => WIDGETS[key]);
  if (scope === "insumos") return SUPPLY_ORDER.map((key) => WIDGETS[key]);
  if (scope === "informatica") {
    return withSupplyScopeTitles(
      INFO_SUPPLY_ORDER.map((key) => WIDGETS[key]),
      scope,
    );
  }
  const order =
    role === "admin" ? ADMIN_ORDER : role === "solicitante" ? SOLICITANTE_ORDER : AGENTE_ORDER;
  const scoped = scope === "chamados" ? order.filter((key) => TICKET_KEYS.has(key)) : order;
  return scoped.map((key) => WIDGETS[key]);
}

/**
 * Combina o layout salvo com o catálogo do painel: descarta chaves inválidas,
 * remove duplicatas e acrescenta no fim os quadros que ainda não estavam salvos.
 */
export function resolveDashboardLayout(
  role: Role,
  stored: DashboardWidgetPref[],
  scope: DashboardScope = "principal",
  section: DashboardSection = "dashboard",
): DashboardWidgetPref[] {
  const available =
    section === "summary"
      ? dashboardSummaryWidgets(role, scope)
      : section === "alerts"
        ? dashboardAlertWidgets(role, scope)
        : dashboardWidgets(role, scope);
  const valid = new Set(available.map((widget) => widget.key));
  const layout: DashboardWidgetPref[] = [];
  const seen = new Set<string>();

  for (const item of stored) {
    if (!item || !valid.has(item.key) || seen.has(item.key)) continue;
    seen.add(item.key);
    layout.push({ key: item.key, visible: item.visible !== false });
  }
  for (const widget of available) {
    if (!seen.has(widget.key)) layout.push({ key: widget.key, visible: true });
  }
  return layout;
}

export function dashboardWidget(
  key: string,
  scope: DashboardScope = "principal",
): DashboardWidget | undefined {
  const widget = WIDGETS[key];
  if (!widget) return undefined;
  const override = scope === "informatica" ? INFO_WIDGET_TITLES[key] : undefined;
  return override ? { ...widget, ...override } : widget;
}

export function dashboardSummaryWidget(key: string): DashboardWidget | undefined {
  return SUMMARY_WIDGETS[key];
}

export function dashboardAlertWidget(key: string): DashboardWidget | undefined {
  return ALERT_WIDGETS[key];
}
