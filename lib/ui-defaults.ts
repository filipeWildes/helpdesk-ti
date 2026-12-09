/**
 * Padrões de layout do sistema: colunas das listas (ordem, colunas ocultas e
 * larguras), painéis do dashboard (widgets) e os quadros do dashboard.
 *
 * Os valores abaixo foram capturados da instalação em uso (tela de Colunas de cada
 * lista, painel e dashboard) e passam a ser o padrão de todos os usuários: são
 * aplicados uma vez aos usuários existentes e a cada conta criada. Quem já tem a
 * própria configuração — ou a salvar depois — continua com a sua; o padrão só
 * preenche o que ainda não existe.
 */

import type { DatabaseSync } from "node:sqlite";
import {
  dashboardMetric,
  dashboardMetricsForRole,
  metricAcceptsKind,
  type DashboardBlockKind,
} from "./dashboard-blocks";
import type { Role } from "./types";

/** Versão dos padrões. Subir o número aplica os novos valores aos usuários existentes. */
export const UI_DEFAULTS_VERSION = 2;

const VERSION_KEY = "ui_defaults_version";

interface DashboardWidgetDefault {
  key: string;
  position: number;
  /** Painel (resumo) ou dashboard: o mesmo `scope` dos widgets salvos pelo usuário. */
  scope: string;
  visible: boolean;
}

interface DashboardBlockDefault {
  title: string;
  kind: string;
  metric: string;
  position: number;
  span: number;
  target: number;
}

interface TableLayoutDefault {
  tableKey: string;
  widths: Record<string, number>;
  order: string[];
  hidden: string[];
  unlocked?: string[];
  locked?: string[];
}

/** Painéis do resumo e do dashboard, na ordem e com a visibilidade da instalação em uso. */
const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetDefault[] = [
  { key: "status", position: 1, scope: "principal", visible: true },
  { key: "summaryOpen", position: 1, scope: "principal", visible: true },
  { key: "sector", position: 2, scope: "principal", visible: true },
  { key: "summarySuppliesLow", position: 2, scope: "principal", visible: true },
  { key: "supplyStock", position: 3, scope: "principal", visible: true },
  { key: "summaryEquipmentAttention", position: 3, scope: "principal", visible: true },
  { key: "priority", position: 4, scope: "principal", visible: false },
  { key: "summaryBreached", position: 4, scope: "principal", visible: true },
  { key: "sla", position: 5, scope: "principal", visible: false },
  { key: "summarySupplies", position: 5, scope: "principal", visible: false },
  { key: "user", position: 6, scope: "principal", visible: false },
  { key: "summaryUnassigned", position: 6, scope: "principal", visible: false },
  { key: "equipment", position: 7, scope: "principal", visible: false },
  { key: "summaryEquipmentTotal", position: 7, scope: "principal", visible: false },
  { key: "category", position: 8, scope: "principal", visible: false },
  { key: "summaryCompliance", position: 8, scope: "principal", visible: false },
  { key: "team", position: 9, scope: "principal", visible: false },
  { key: "channel", position: 10, scope: "principal", visible: false },
  { key: "equipmentCategory", position: 11, scope: "principal", visible: false },
];

/** Quadros do dashboard criados na instalação em uso, na ordem exibida. */
const DEFAULT_DASHBOARD_BLOCKS: DashboardBlockDefault[] = [
  {
    title: "Eventos nos últimos 7 dias",
    kind: "indicador",
    metric: "atividades_7d",
    position: 1,
    span: 1,
    target: 0,
  },
  {
    title: "Chamados em aberto",
    kind: "indicador",
    metric: "chamados_abertos",
    position: 2,
    span: 1,
    target: 0,
  },
  {
    title: "Insumos abaixo do mínimo",
    kind: "indicador",
    metric: "insumos_abaixo_minimo",
    position: 3,
    span: 1,
    target: 0,
  },
  {
    title: "Cumprimento de SLA",
    kind: "medidor",
    metric: "chamados_sla_cumprimento",
    position: 4,
    span: 1,
    target: 0,
  },
  {
    title: "Eventos por dia",
    kind: "linha",
    metric: "atividades_por_dia",
    position: 5,
    span: 1,
    target: 0,
  },
  {
    title: "Chamados por setor",
    kind: "ranking",
    metric: "chamados_por_setor",
    position: 6,
    span: 1,
    target: 0,
  },
];

/** Ordem, colunas ocultas e larguras de cada lista, como configuradas na instalação em uso. */
const DEFAULT_TABLE_LAYOUTS: TableLayoutDefault[] = [
  {
    tableKey: "/admin/cidades#0",
    widths: { numero: 61, cidade: 139, uf: 54, filiais: 154, observacoes: 575, acoes: 110 },
    order: ["numero", "cidade", "uf", "filiais", "observacoes", "desde", "acoes"],
    hidden: ["desde"],
  },
  {
    tableKey: "/admin/configuracoes/ia#0",
    widths: { numero: 58, "col-1": 204, "col-2": 576, "col-3": 101, "col-4": 156 },
    order: [],
    hidden: [],
  },
  {
    tableKey: "/admin/equipamentos/computadores#0",
    widths: {
      numero: 54,
      tipo: 56,
      marca: 64,
      item: 179,
      situacao: 139,
      filial: 89,
      responsavel: 256,
      setor: 122,
      modelo: 165,
      processador: 131,
      ram: 72,
      armazenamento: 152,
      serie: 167,
      patrimonio: 114,
      acoes: 115,
    },
    order: [
      "numero",
      "situacao",
      "imagem",
      "tipo",
      "marca",
      "item",
      "filial",
      "responsavel",
      "setor",
      "modelo",
      "processador",
      "ram",
      "armazenamento",
      "serie",
      "patrimonio",
      "localizacao",
      "desde",
      "acoes",
    ],
    hidden: ["imagem", "localizacao", "desde"],
  },
  {
    tableKey: "/admin/equipamentos/impressoras#0",
    widths: {
      numero: 48,
      imagem: 73,
      impressora: 333,
      situacao: 148,
      filial: 74,
      modelo: 172,
      tipo: 190,
      local: 115,
      observacao: 193,
      consumos: 112,
      acoes: 120,
    },
    order: [
      "numero",
      "situacao",
      "marca",
      "imagem",
      "impressora",
      "filial",
      "modelo",
      "patrimonio",
      "tipo",
      "local",
      "observacao",
      "consumos",
      "ultima",
      "acoes",
    ],
    hidden: ["patrimonio", "ultima"],
  },
  {
    tableKey: "/admin/equipamentos/smartphones#0",
    widths: {
      numero: 48,
      marca: 66,
      item: 189,
      filial: 91,
      situacao: 137,
      modelo: 138,
      telefone: 140,
      setor: 111,
      responsavel: 242,
      acoes: 133,
    },
    order: [
      "numero",
      "situacao",
      "imagem",
      "marca",
      "item",
      "filial",
      "modelo",
      "telefone",
      "setor",
      "responsavel",
      "patrimonio",
      "tipo",
      "serie",
      "localizacao",
      "desde",
      "acoes",
    ],
    hidden: ["imagem", "patrimonio", "tipo", "serie", "localizacao", "desde"],
  },
  {
    tableKey: "/admin/impressao/lista#0",
    widths: {
      numero: 50,
      imagem: 72,
      insumo: 219,
      categoria: 100,
      saldo: 139,
      observacao: 219,
      filial: 80,
      minimo: 89,
      saidas: 122,
      acoes: 198,
    },
    order: [
      "numero",
      "selecao",
      "imagem",
      "insumo",
      "categoria",
      "saldo",
      "unidade",
      "observacao",
      "filial",
      "minimo",
      "saidas",
      "acoes",
    ],
    hidden: ["unidade"],
    unlocked: [],
    locked: [],
  },
  {
    tableKey: "/admin/impressao/movimentacoes#0",
    widths: {
      numero: 48,
      data: 206,
      registro: 131,
      quando: 82,
      insumo: 205,
      tipo: 137,
      situacao: 127,
      qtd: 136,
      impressora: 125,
      setor: 75,
      solicitante: 113,
      responsavel: 120,
      observacao: 117,
      acoes: 79,
    },
    order: [],
    hidden: [],
  },
  {
    tableKey: "/admin/informatica/lista#0",
    widths: {
      numero: 48,
      imagem: 76,
      insumo: 146,
      modelo: 89,
      unidade: 93,
      observacao: 117,
      filial: 73,
      categoria: 102,
      saldo: 137,
      minimo: 87,
      saidas: 109,
      acoes: 187,
    },
    order: [],
    hidden: [],
  },
  {
    tableKey: "/admin/logs#0",
    widths: {
      numero: 48,
      quando: 132,
      tipo: 109,
      acao: 96,
      evento: 352,
      detalhe: 352,
      quem: 112,
      contexto: 119,
    },
    order: [],
    hidden: [],
  },
  {
    tableKey: "/admin/setores#0",
    widths: { numero: 54, setor: 152, filial: 260, usuarios: 116, observacoes: 387, acoes: 117 },
    order: ["numero", "setor", "filial", "usuarios", "observacoes", "desde", "acoes"],
    hidden: ["desde"],
  },
  {
    tableKey: "/chamados#0",
    widths: {
      numero: 48,
      chamado: 281,
      data: 129,
      status: 150,
      priority: 147,
      sla: 148,
      assignee: 127,
      requester: 126,
      sector: 75,
    },
    order: [
      "numero",
      "sector",
      "requester",
      "imagem",
      "chamado",
      "data",
      "status",
      "priority",
      "sla",
      "assignee",
      "channel",
      "team",
      "updated",
    ],
    hidden: ["imagem", "channel", "team", "updated", "assignee"],
  },
  {
    tableKey: "/usuarios#0",
    widths: {
      numero: 54,
      imagem: 84,
      usuario: 245,
      login: 146,
      email: 235,
      setor: 126,
      filial: 157,
      papel: 151,
      status: 147,
      acoes: 186,
    },
    order: [
      "numero",
      "imagem",
      "usuario",
      "login",
      "email",
      "desde",
      "setor",
      "filial",
      "papel",
      "fila",
      "status",
      "acoes",
    ],
    hidden: ["desde", "fila"],
  },
];

/**
 * Quadros padrão liberados para o papel: só entram os que usam informações do
 * escopo do usuário (o solicitante vê apenas Chamados; o técnico não vê
 * Atividades) e cujo tipo aceita o formato da informação. As posições são
 * renumeradas para não deixar buracos quando algum quadro sai.
 */
function defaultBlocksForRole(role: Role): DashboardBlockDefault[] {
  const allowed = new Set(dashboardMetricsForRole(role).map((metric) => metric.key));
  return DEFAULT_DASHBOARD_BLOCKS.filter((block) => {
    const metric = dashboardMetric(block.metric);
    return Boolean(
      metric &&
        allowed.has(metric.key) &&
        metricAcceptsKind(metric, block.kind as DashboardBlockKind),
    );
  }).map((block, index) => ({ ...block, position: index + 1 }));
}

function roleOf(db: DatabaseSync, userId: number): Role {
  const row = db.prepare("SELECT role FROM users WHERE id = ?").get(userId) as
    | { role: Role }
    | undefined;
  return row?.role ?? "solicitante";
}

/**
 * Remove os quadros padrão que não pertencem ao escopo do papel — só as linhas
 * idênticas ao padrão (título + métrica), nunca quadros criados pelo usuário — e
 * renumera as posições restantes. Roda uma vez por versão dos padrões.
 */
function syncDefaultBlocksWithRole(db: DatabaseSync, userId: number, role: Role): void {
  const allowed = new Set(dashboardMetricsForRole(role).map((metric) => metric.key));
  const disallowed = DEFAULT_DASHBOARD_BLOCKS.filter((block) => !allowed.has(block.metric));
  if (!disallowed.length) return;

  const remove = db.prepare(
    "DELETE FROM dashboard_blocks WHERE user_id = ? AND metric = ? AND title = ?",
  );
  let removed = 0;
  for (const block of disallowed) {
    removed += Number(remove.run(userId, block.metric, block.title).changes ?? 0);
  }
  if (!removed) return;

  const rows = db
    .prepare("SELECT id FROM dashboard_blocks WHERE user_id = ? ORDER BY position, id")
    .all(userId) as Array<{ id: number }>;
  const renumber = db.prepare("UPDATE dashboard_blocks SET position = ? WHERE id = ?");
  rows.forEach((row, index) => renumber.run(index + 1, row.id));
}

/**
 * Aplica os padrões a um usuário, sem tocar no que ele já configurou: preenche
 * apenas o que ainda não existe (widgets, quadros do dashboard e cada lista). Os
 * quadros padrão respeitam o escopo por papel de quem recebe.
 */
export function seedUserLayout(db: DatabaseSync, userId: number, role?: Role): void {
  const now = new Date().toISOString();
  const effectiveRole = role ?? roleOf(db, userId);

  const hasWidgets = db
    .prepare("SELECT 1 FROM dashboard_widgets WHERE user_id = ? LIMIT 1")
    .get(userId);
  if (!hasWidgets) {
    const insert = db.prepare(
      "INSERT INTO dashboard_widgets (user_id, scope, widget_key, position, visible) VALUES (?, ?, ?, ?, ?)",
    );
    for (const widget of DEFAULT_DASHBOARD_WIDGETS) {
      insert.run(userId, widget.scope, widget.key, widget.position, widget.visible ? 1 : 0);
    }
  }

  const hasBlocks = db
    .prepare("SELECT 1 FROM dashboard_blocks WHERE user_id = ? LIMIT 1")
    .get(userId);
  if (!hasBlocks) {
    const insert = db.prepare(
      `INSERT INTO dashboard_blocks (user_id, title, kind, metric, position, span, target, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const block of defaultBlocksForRole(effectiveRole)) {
      insert.run(
        userId,
        block.title,
        block.kind,
        block.metric,
        block.position,
        block.span,
        block.target,
        now,
        now,
      );
    }
  }

  const saved = new Set(
    (
      db
        .prepare("SELECT table_key FROM table_column_prefs WHERE user_id = ?")
        .all(userId) as Array<{ table_key: string }>
    ).map((row) => row.table_key),
  );
  const insertTable = db.prepare(
    `INSERT INTO table_column_prefs (user_id, table_key, widths, layout, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, table_key) DO NOTHING`,
  );
  for (const table of DEFAULT_TABLE_LAYOUTS) {
    if (saved.has(table.tableKey)) continue;
    insertTable.run(
      userId,
      table.tableKey,
      JSON.stringify(table.widths),
      JSON.stringify({
        order: table.order,
        hidden: table.hidden,
        unlocked: table.unlocked ?? [],
        locked: table.locked ?? [],
      }),
      now,
    );
  }
}

/**
 * Aplica os padrões a todos os usuários existentes, uma única vez por versão dos
 * padrões. Chamado na abertura do banco, antes da primeira consulta da aplicação.
 */
export function seedAllUserLayouts(db: DatabaseSync): void {
  const version = String(UI_DEFAULTS_VERSION);
  const current = db.prepare("SELECT value FROM app_settings WHERE key = ?").get(VERSION_KEY) as
    | { value: string }
    | undefined;
  if (current?.value === version) return;

  const users = db.prepare("SELECT id, role FROM users ORDER BY id").all() as Array<{
    id: number;
    role: Role;
  }>;
  db.exec("BEGIN");
  try {
    for (const user of users) {
      // Usuários que já receberam os padrões antigos perdem os quadros fora do
      // próprio escopo antes de o restante ser preenchido.
      syncDefaultBlocksWithRole(db, user.id, user.role);
      seedUserLayout(db, user.id, user.role);
    }
    db.prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).run(VERSION_KEY, version, new Date().toISOString());
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
