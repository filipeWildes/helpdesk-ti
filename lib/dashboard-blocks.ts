/**
 * Catálogo do Painel 2: tipos de quadro, larguras e as informações que podem ser
 * exibidas, todas ligadas aos dados do sistema (chamados, equipamentos, insumos e
 * atividades). Sem acesso ao banco: pode ser importado também pela interface.
 */

import type { Role } from "./types";

export type DashboardBlockKind =
  | "indicador"
  | "medidor"
  | "faixa"
  | "ranking"
  | "barras"
  | "linha"
  | "area"
  | "tabela";

export type DashboardBlockSpan = 1 | 2 | 3;

/** Formato do dado de origem: número, percentual, lista, série diária ou tabela. */
export type MetricShape = "numero" | "percentual" | "lista" | "serie" | "tabela";

export type MetricGroup = "Chamados" | "Equipamentos" | "Insumos" | "Atividades";

export interface DashboardMetric {
  key: string;
  label: string;
  group: MetricGroup;
  description: string;
  /** Unidade exibida ao lado do número (chamados, itens, %, …). */
  unit: string;
  shape: MetricShape;
  /** Colunas da tabela, quando o dado já vem em linhas. */
  columns?: string[];
}

/** Quadro salvo: cada usuário monta o próprio painel. */
export interface DashboardBlockRow {
  id: number;
  user_id: number;
  title: string;
  kind: DashboardBlockKind;
  metric: string;
  position: number;
  span: DashboardBlockSpan;
  target: number;
  created_at: string;
  updated_at: string;
}

export const DASHBOARD_BLOCK_KINDS: Array<{
  value: DashboardBlockKind;
  label: string;
  description: string;
  shapes: MetricShape[];
}> = [
  {
    value: "indicador",
    label: "Indicador",
    description: "Número em destaque, com rótulo e dica (total de chamados, saldo em estoque…).",
    shapes: ["numero", "percentual"],
  },
  {
    value: "medidor",
    label: "Medidor",
    description: "Percentual em anel, ideal para cumprimento de SLA e taxa de atenção.",
    shapes: ["percentual"],
  },
  {
    value: "faixa",
    label: "Faixa de progresso",
    description: "Barra horizontal comparando o valor com a meta definida no quadro.",
    shapes: ["numero", "percentual"],
  },
  {
    value: "ranking",
    label: "Ranking",
    description: "Lista ordenada com barra proporcional (setores, categorias, solicitantes…).",
    shapes: ["lista"],
  },
  {
    value: "barras",
    label: "Gráfico de barras",
    description: "Colunas comparando categorias ou os dias de uma série.",
    shapes: ["lista", "serie"],
  },
  {
    value: "linha",
    label: "Gráfico de linha",
    description: "Evolução diária de chamados, resoluções, movimentações ou eventos.",
    shapes: ["serie"],
  },
  {
    value: "area",
    label: "Gráfico de área",
    description: "Mesma evolução da linha, com a área preenchida.",
    shapes: ["serie"],
  },
  {
    value: "tabela",
    label: "Tabela",
    description: "Linhas e colunas para itens em reposição, últimas atividades etc.",
    shapes: ["tabela", "lista"],
  },
];

export const DASHBOARD_BLOCK_SPANS: Array<{ value: DashboardBlockSpan; label: string }> = [
  { value: 1, label: "1 coluna" },
  { value: 2, label: "2 colunas" },
  { value: 3, label: "Largura total" },
];

const METRIC_GROUPS: MetricGroup[] = ["Chamados", "Equipamentos", "Insumos", "Atividades"];

export const DASHBOARD_METRICS: DashboardMetric[] = [
  /* ---------------------------------------------------------------- *
   * Chamados
   * ---------------------------------------------------------------- */
  {
    key: "chamados_total",
    label: "Total de chamados",
    group: "Chamados",
    description: "Todos os chamados visíveis para você.",
    unit: "chamados",
    shape: "numero",
  },
  {
    key: "chamados_abertos",
    label: "Chamados em aberto",
    group: "Chamados",
    description: "Aguardando triagem, em andamento ou aguardando o solicitante.",
    unit: "chamados",
    shape: "numero",
  },
  {
    key: "chamados_andamento",
    label: "Em andamento",
    group: "Chamados",
    description: "Chamados já assumidos pela equipe técnica.",
    unit: "chamados",
    shape: "numero",
  },
  {
    key: "chamados_aguardando",
    label: "Aguardando solicitante",
    group: "Chamados",
    description: "Chamados parados à espera de uma resposta de quem abriu.",
    unit: "chamados",
    shape: "numero",
  },
  {
    key: "chamados_sem_responsavel",
    label: "Sem responsável",
    group: "Chamados",
    description: "Chamados em aberto que ainda não foram atribuídos.",
    unit: "chamados",
    shape: "numero",
  },
  {
    key: "chamados_sla_violado",
    label: "SLA violado",
    group: "Chamados",
    description: "Chamados em aberto com prazo de resposta ou resolução estourado.",
    unit: "chamados",
    shape: "numero",
  },
  {
    key: "chamados_sla_risco",
    label: "SLA em risco",
    group: "Chamados",
    description: "Chamados que entram em risco nas próximas horas.",
    unit: "chamados",
    shape: "numero",
  },
  {
    key: "chamados_sla_cumprimento",
    label: "Cumprimento de SLA",
    group: "Chamados",
    description: "Percentual de chamados resolvidos dentro do prazo.",
    unit: "%",
    shape: "percentual",
  },
  {
    key: "chamados_resolvidos_7d",
    label: "Resolvidos nos últimos 7 dias",
    group: "Chamados",
    description: "Chamados concluídos recentemente.",
    unit: "chamados",
    shape: "numero",
  },
  {
    key: "chamados_por_status",
    label: "Chamados por status",
    group: "Chamados",
    description: "Situação atual: aberto, em andamento, aguardando, resolvido e cancelado.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_prioridade",
    label: "Chamados por prioridade",
    group: "Chamados",
    description: "Distribuição dos chamados pela urgência cadastrada.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_sla",
    label: "Chamados por situação de SLA",
    group: "Chamados",
    description: "Prazos cumpridos, em risco, violados e ainda no prazo.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_setor",
    label: "Chamados por setor",
    group: "Chamados",
    description: "Volume de atendimentos por área da empresa.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_categoria",
    label: "Chamados por categoria",
    group: "Chamados",
    description: "Assuntos e tipos de problema mais recorrentes.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_fila",
    label: "Chamados por fila",
    group: "Chamados",
    description: "Chamados pela equipe responsável.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_canal",
    label: "Chamados por canal",
    group: "Chamados",
    description: "Como o chamado chegou: portal, e-mail, telefone e demais canais.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_solicitante",
    label: "Chamados por solicitante",
    group: "Chamados",
    description: "Quem mais abriu chamados no período.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_responsavel",
    label: "Chamados por responsável",
    group: "Chamados",
    description: "Carga de trabalho por técnico responsável.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_por_equipamento",
    label: "Chamados por equipamento",
    group: "Chamados",
    description: "Itens do inventário com mais chamados abertos.",
    unit: "chamados",
    shape: "lista",
  },
  {
    key: "chamados_criados_por_dia",
    label: "Chamados criados por dia",
    group: "Chamados",
    description: "Volume diário de abertura nos últimos 14 dias.",
    unit: "chamados",
    shape: "serie",
  },
  {
    key: "chamados_resolvidos_por_dia",
    label: "Chamados resolvidos por dia",
    group: "Chamados",
    description: "Conclusões diárias nos últimos 14 dias.",
    unit: "chamados",
    shape: "serie",
  },

  /* ---------------------------------------------------------------- *
   * Equipamentos
   * ---------------------------------------------------------------- */
  {
    key: "equipamentos_total",
    label: "Total no inventário",
    group: "Equipamentos",
    description: "Computadores, smartphones, monitores, rede, impressoras e outros.",
    unit: "equipamentos",
    shape: "numero",
  },
  {
    key: "equipamentos_em_uso",
    label: "Equipamentos em uso",
    group: "Equipamentos",
    description: "Itens vinculados a um usuário ou setor.",
    unit: "equipamentos",
    shape: "numero",
  },
  {
    key: "equipamentos_livres",
    label: "Equipamentos livres",
    group: "Equipamentos",
    description: "Itens disponíveis para entrega.",
    unit: "equipamentos",
    shape: "numero",
  },
  {
    key: "equipamentos_manutencao",
    label: "Em manutenção",
    group: "Equipamentos",
    description: "Itens em reparo ou diagnóstico.",
    unit: "equipamentos",
    shape: "numero",
  },
  {
    key: "equipamentos_defeito",
    label: "Com defeito",
    group: "Equipamentos",
    description: "Itens aguardando avaliação técnica.",
    unit: "equipamentos",
    shape: "numero",
  },
  {
    key: "equipamentos_descartados",
    label: "Descartados",
    group: "Equipamentos",
    description: "Itens fora de operação.",
    unit: "equipamentos",
    shape: "numero",
  },
  {
    key: "equipamentos_sem_responsavel",
    label: "Sem responsável",
    group: "Equipamentos",
    description: "Itens do inventário sem usuário vinculado.",
    unit: "equipamentos",
    shape: "numero",
  },
  {
    key: "equipamentos_atencao_percentual",
    label: "Taxa de atenção",
    group: "Equipamentos",
    description: "Percentual do inventário em manutenção ou com defeito.",
    unit: "%",
    shape: "percentual",
  },
  {
    key: "equipamentos_por_categoria",
    label: "Inventário por categoria",
    group: "Equipamentos",
    description: "Computadores, smartphones, TVs e monitores, rede, impressoras e outros.",
    unit: "equipamentos",
    shape: "lista",
  },
  {
    key: "equipamentos_por_status",
    label: "Inventário por situação",
    group: "Equipamentos",
    description: "Em uso, livre, em manutenção, com defeito e descartado.",
    unit: "equipamentos",
    shape: "lista",
  },
  {
    key: "equipamentos_por_setor",
    label: "Equipamentos por setor",
    group: "Equipamentos",
    description: "Distribuição do parque entre as áreas.",
    unit: "equipamentos",
    shape: "lista",
  },
  {
    key: "equipamentos_por_tipo",
    label: "Equipamentos por tipo",
    group: "Equipamentos",
    description: "Perfil técnico do inventário (notebook, desktop, impressora…).",
    unit: "equipamentos",
    shape: "lista",
  },
  {
    key: "equipamentos_por_filial",
    label: "Equipamentos por filial",
    group: "Equipamentos",
    description: "Itens por cidade e filial.",
    unit: "equipamentos",
    shape: "lista",
  },

  /* ---------------------------------------------------------------- *
   * Insumos
   * ---------------------------------------------------------------- */
  {
    key: "insumos_total",
    label: "Itens cadastrados",
    group: "Insumos",
    description: "Insumos de impressão e de informática no catálogo.",
    unit: "itens",
    shape: "numero",
  },
  {
    key: "insumos_saldo",
    label: "Saldo em estoque",
    group: "Insumos",
    description: "Somatório das entradas menos as saídas de todos os insumos.",
    unit: "unidades",
    shape: "numero",
  },
  {
    key: "insumos_abaixo_minimo",
    label: "Itens abaixo do mínimo",
    group: "Insumos",
    description: "Insumos no estoque mínimo ou abaixo dele.",
    unit: "itens",
    shape: "numero",
  },
  {
    key: "insumos_consumo_30d",
    label: "Consumo nos últimos 30 dias",
    group: "Insumos",
    description: "Saídas registradas no período.",
    unit: "unidades",
    shape: "numero",
  },
  {
    key: "insumos_entradas_30d",
    label: "Entradas nos últimos 30 dias",
    group: "Insumos",
    description: "Reposições lançadas no período.",
    unit: "unidades",
    shape: "numero",
  },
  {
    key: "insumos_saidas_30d",
    label: "Saídas nos últimos 30 dias",
    group: "Insumos",
    description: "Retiradas lançadas no período.",
    unit: "unidades",
    shape: "numero",
  },
  {
    key: "insumos_por_categoria",
    label: "Itens por categoria",
    group: "Insumos",
    description: "Toner, tinta, papel, mouse, teclado e demais categorias.",
    unit: "itens",
    shape: "lista",
  },
  {
    key: "insumos_por_area",
    label: "Itens por área",
    group: "Insumos",
    description: "Insumos de impressão e de informática.",
    unit: "itens",
    shape: "lista",
  },
  {
    key: "insumos_por_filial",
    label: "Insumos por filial",
    group: "Insumos",
    description: "Itens do catálogo por filial.",
    unit: "itens",
    shape: "lista",
  },
  {
    key: "insumos_top_consumo",
    label: "Maior consumo no mês",
    group: "Insumos",
    description: "Insumos com mais saídas nos últimos 30 dias.",
    unit: "unidades",
    shape: "lista",
  },
  {
    key: "insumos_movimentos_tipo",
    label: "Entradas e saídas",
    group: "Insumos",
    description: "Comparativo das movimentações dos últimos 30 dias.",
    unit: "movimentações",
    shape: "lista",
  },
  {
    key: "insumos_movimentos_por_dia",
    label: "Movimentações por dia",
    group: "Insumos",
    description: "Entradas e saídas diárias nos últimos 14 dias.",
    unit: "movimentações",
    shape: "serie",
  },
  {
    key: "insumos_reposicao",
    label: "Itens em reposição",
    group: "Insumos",
    description: "Insumos no mínimo com saldo, mínimo e área.",
    unit: "itens",
    shape: "tabela",
    columns: ["Item", "Saldo", "Mínimo", "Área"],
  },

  /* ---------------------------------------------------------------- *
   * Atividades
   * ---------------------------------------------------------------- */
  {
    key: "atividades_total",
    label: "Eventos registrados",
    group: "Atividades",
    description: "Total de registros do log geral do sistema.",
    unit: "eventos",
    shape: "numero",
  },
  {
    key: "atividades_7d",
    label: "Eventos nos últimos 7 dias",
    group: "Atividades",
    description: "Movimentação recente do sistema.",
    unit: "eventos",
    shape: "numero",
  },
  {
    key: "atividades_por_tipo",
    label: "Eventos por tipo",
    group: "Atividades",
    description: "Chamados, mensagens, equipamentos, estoque, usuários e demais tipos.",
    unit: "eventos",
    shape: "lista",
  },
  {
    key: "atividades_por_dia",
    label: "Eventos por dia",
    group: "Atividades",
    description: "Volume diário de atividades nos últimos 14 dias.",
    unit: "eventos",
    shape: "serie",
  },
  {
    key: "atividades_recentes",
    label: "Últimas atividades",
    group: "Atividades",
    description: "Registros mais recentes do log, com data, tipo, resumo e autor.",
    unit: "eventos",
    shape: "tabela",
    columns: ["Data", "Tipo", "Resumo", "Autor"],
  },
];

const METRICS_BY_KEY = new Map(DASHBOARD_METRICS.map((metric) => [metric.key, metric]));

export function dashboardMetric(key: string): DashboardMetric | undefined {
  return METRICS_BY_KEY.get(key);
}

export function blockKindFor(value: string) {
  return DASHBOARD_BLOCK_KINDS.find((kind) => kind.value === value);
}

export function blockKindLabel(value: string): string {
  return blockKindFor(value)?.label ?? value;
}

/** O tipo de quadro aceita o formato da informação (número, lista, série…)? */
export function metricAcceptsKind(metric: DashboardMetric, kind: DashboardBlockKind): boolean {
  return blockKindFor(kind)?.shapes.includes(metric.shape) ?? false;
}

/** Grupos liberados por papel: solicitante só vê os próprios chamados. */
export function metricGroupsFor(role: Role): MetricGroup[] {
  if (role === "admin") return [...METRIC_GROUPS];
  if (role === "agente") return ["Chamados", "Equipamentos", "Insumos"];
  return ["Chamados"];
}

export function dashboardMetricsForRole(role: Role): DashboardMetric[] {
  const groups = new Set(metricGroupsFor(role));
  return DASHBOARD_METRICS.filter((metric) => groups.has(metric.group));
}

export function dashboardMetricsForKind(
  kind: DashboardBlockKind,
  role: Role = "admin",
): DashboardMetric[] {
  return dashboardMetricsForRole(role).filter((metric) => metricAcceptsKind(metric, kind));
}

/** Tipos de quadro que têm ao menos uma informação liberada para o papel. */
export function dashboardBlockKindsForRole(role: Role) {
  const metrics = dashboardMetricsForRole(role);
  return DASHBOARD_BLOCK_KINDS.filter((kind) =>
    metrics.some((metric) => kind.shapes.includes(metric.shape)),
  );
}

export function dashboardSpan(value: unknown): DashboardBlockSpan {
  const span = Number(value);
  return span === 2 || span === 3 ? span : 1;
}

export function spanLabel(span: number): string {
  return DASHBOARD_BLOCK_SPANS.find((option) => option.value === span)?.label ?? "1 coluna";
}

export function shapeLabel(shape: MetricShape): string {
  const labels: Record<MetricShape, string> = {
    numero: "número",
    percentual: "percentual",
    lista: "lista/ranking",
    serie: "série diária",
    tabela: "tabela",
  };
  return labels[shape];
}
