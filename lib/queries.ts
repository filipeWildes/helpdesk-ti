import { getDb } from "./db";
import {
  resolveDashboardLayout,
  type DashboardScope,
  type DashboardSection,
} from "./dashboard";
import { describeEvent } from "./timeline";
import { isOpen, resolutionSla, responseSla, slaBreached, ticketSlaSummary } from "./sla";
import {
  STATUS_LABELS,
  equipmentStatusLabel,
  equipmentTypeLabel,
  supplyCategoryLabel,
  type DashboardWidgetPref,
  type EquipmentCategory,
  type EquipmentRow,
  type EventRow,
  type FormFieldRow,
  type FormOption,
  type FormScope,
  type MessageRow,
  type PrintSupplyRow,
  type PrinterRow,
  type SectorRow,
  type SupplyMovementRow,
  type TicketAttachment,
  type TicketDetail,
  type TicketFieldValue,
  type TicketListItem,
  type TeamRow,
  type UserRow,
} from "./types";

const TICKET_SELECT = `
  SELECT t.*,
         r.name  AS requester_name,
         r.email AS requester_email,
         a.name  AS assignee_name,
         tm.name AS team_name,
         c.name  AS category_name,
         eq.name AS equipment_name,
         eq.asset_tag AS equipment_asset_tag,
         s.name AS sector_name,
         (SELECT '/uploads/' || ta.stored_name FROM ticket_attachments ta
           WHERE ta.ticket_id = t.id AND ta.mime_type LIKE 'image/%'
           ORDER BY ta.id LIMIT 1) AS attachment_path,
         (SELECT ta.file_name FROM ticket_attachments ta
           WHERE ta.ticket_id = t.id AND ta.mime_type LIKE 'image/%'
           ORDER BY ta.id LIMIT 1) AS attachment_name
    FROM tickets t
    JOIN users r      ON r.id = t.requester_id
    LEFT JOIN users a ON a.id = t.assignee_id
    LEFT JOIN teams tm ON tm.id = t.team_id
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN equipment eq ON eq.id = t.equipment_id
    LEFT JOIN sectors s ON s.id = t.sector_id
`;

export interface TicketFilters {
  status?: string;
  priority?: string;
  teamId?: number;
  assigneeId?: number;
  /** Somente chamados ainda sem responsável. */
  unassigned?: boolean;
  requesterId?: number;
  sectorId?: number;
  equipmentId?: number;
  q?: string;
  unreadFor?: number;
  limit?: number;
  /** Fila padrão: do mais antigo para o mais novo. */
  order?: "asc" | "desc";
}

export function listTickets(filters: TicketFilters = {}): TicketListItem[] {
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (filters.status && filters.status !== "todos") {
    if (filters.status === "abertos") {
      where.push("t.status IN ('aberto','em_andamento','aguardando')");
    } else if (filters.status === "encerrados") {
      where.push("t.status IN ('resolvido','fechado','cancelado')");
    } else {
      where.push("t.status = ?");
      params.push(filters.status);
    }
  }
  if (filters.priority && filters.priority !== "todas") {
    where.push("t.priority = ?");
    params.push(filters.priority);
  }
  if (filters.teamId) {
    where.push("t.team_id = ?");
    params.push(filters.teamId);
  }
  if (filters.assigneeId) {
    where.push("t.assignee_id = ?");
    params.push(filters.assigneeId);
  }
  if (filters.unassigned) {
    where.push("t.assignee_id IS NULL");
  }
  if (filters.requesterId) {
    where.push("t.requester_id = ?");
    params.push(filters.requesterId);
  }
  if (filters.sectorId) {
    where.push("t.sector_id = ?");
    params.push(filters.sectorId);
  }
  if (filters.equipmentId) {
    where.push("t.equipment_id = ?");
    params.push(filters.equipmentId);
  }
  if (filters.q) {
    where.push("(t.subject LIKE ? OR t.description LIKE ? OR CAST(t.id AS TEXT) LIKE ?)");
    const like = `%${filters.q}%`;
    params.push(like, like, like);
  }
  if (filters.unreadFor) {
    where.push(
      "NOT EXISTS (SELECT 1 FROM ticket_views v WHERE v.ticket_id = t.id AND v.user_id = ?)",
    );
    params.push(filters.unreadFor);
  }

  const direction = filters.order === "desc" ? "DESC" : "ASC";
  const sql = `${TICKET_SELECT}
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY t.created_at ${direction}, t.id ${direction}
    LIMIT ?`;

  return getDb()
    .prepare(sql)
    .all(...params, filters.limit ?? 200) as unknown as TicketListItem[];
}

export function getTicket(id: number): TicketDetail | undefined {
  return getDb()
    .prepare(`${TICKET_SELECT} WHERE t.id = ?`)
    .get(id) as unknown as TicketDetail | undefined;
}

/** Registra a primeira leitura do chamado e informa se o status mudou. */
export function markTicketViewed(userId: number, ticketId: number): boolean {
  const result = getDb()
    .prepare(
      "INSERT INTO ticket_views (user_id, ticket_id, viewed_at) VALUES (?, ?, ?) " +
        "ON CONFLICT(user_id, ticket_id) DO NOTHING",
    )
    .run(userId, ticketId, new Date().toISOString());
  return Number(result.changes) > 0;
}

/**
 * Chamados ainda não lidos pela equipe. O status de não visualizado é exclusivo
 * da operação técnica; solicitantes não participam desse controle.
 */
export function countUnreadTickets(user: UserRow): number {
  if (user.role === "solicitante") return 0;
  return (
    getDb()
      .prepare(
        `SELECT COUNT(*) AS total FROM tickets t
          WHERE NOT EXISTS (
            SELECT 1 FROM ticket_views v WHERE v.ticket_id = t.id AND v.user_id = ?
          )`,
      )
      .get(user.id) as { total: number }
  ).total;
}

/** IDs visualizados entre os chamados da página atual. */
export function viewedTicketIds(userId: number, ticketIds: number[]): Set<number> {
  if (!ticketIds.length) return new Set();
  const placeholders = ticketIds.map(() => "?").join(",");
  const rows = getDb()
    .prepare(
      `SELECT ticket_id FROM ticket_views WHERE user_id = ? AND ticket_id IN (${placeholders})`,
    )
    .all(userId, ...ticketIds) as Array<{ ticket_id: number }>;
  return new Set(rows.map((row) => row.ticket_id));
}

export function getLastVisibleTicketId(user: UserRow): number {
  if (user.role === "solicitante") return 0;
  const scope = user.role === "admin" ? "" : "WHERE t.assignee_id = ?";
  const params = user.role === "admin" ? [] : [user.id];
  return (
    getDb()
      .prepare(`SELECT COALESCE(MAX(t.id), 0) AS lastId FROM tickets t ${scope}`)
      .get(...params) as { lastId: number }
  ).lastId;
}

export function listTicketAttachments(ticketId: number): TicketAttachment[] {
  return getDb()
    .prepare("SELECT * FROM ticket_attachments WHERE ticket_id = ? ORDER BY created_at, id")
    .all(ticketId) as unknown as TicketAttachment[];
}

export function listMessages(ticketId: number, includeInternal: boolean): MessageRow[] {
  const sql = `
    SELECT m.*, u.name AS author_name, u.role AS author_role
      FROM ticket_messages m
      JOIN users u ON u.id = m.author_id
     WHERE m.ticket_id = ? ${includeInternal ? "" : "AND m.internal = 0"}
     ORDER BY m.created_at ASC, m.id ASC`;
  return getDb().prepare(sql).all(ticketId) as unknown as MessageRow[];
}

export function listEvents(ticketId: number): EventRow[] {
  return getDb()
    .prepare(
      `SELECT e.*, u.name AS actor_name
         FROM ticket_events e
         LEFT JOIN users u ON u.id = e.actor_id
        WHERE e.ticket_id = ?
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT 40`,
    )
    .all(ticketId) as unknown as EventRow[];
}

export function listTeams(): TeamRow[] {
  return getDb()
    .prepare("SELECT * FROM teams ORDER BY name")
    .all() as unknown as TeamRow[];
}

export function listCategories(): Array<{ id: number; name: string; team_id: number | null }> {
  return getDb()
    .prepare("SELECT id, name, team_id FROM categories ORDER BY name")
    .all() as unknown as Array<{ id: number; name: string; team_id: number | null }>;
}

/** Itens configuráveis do formulário de chamado. Prioridades vêm da menor para a maior urgência. */
export function listFormOptions(kind: FormOption["kind"]): FormOption[] {
  return getDb()
    .prepare(
      `SELECT * FROM form_options WHERE kind = ?
        ORDER BY CASE WHEN kind = 'prioridade' THEN factor END ASC, name`,
    )
    .all(kind) as unknown as FormOption[];
}

export function listChannels(): FormOption[] {
  return listFormOptions("canal");
}

export function listPriorities(): FormOption[] {
  return listFormOptions("prioridade");
}

export function findFormOption(
  kind: FormOption["kind"],
  slug: string,
): FormOption | undefined {
  return getDb()
    .prepare("SELECT * FROM form_options WHERE kind = ? AND lower(slug) = lower(?)")
    .get(kind, slug) as unknown as FormOption | undefined;
}

/** Rótulo de um item já gravado no chamado; se o item foi excluído, mostra o próprio código. */
export function optionName(kind: FormOption["kind"], slug: string): string {
  return findFormOption(kind, slug)?.name ?? slug;
}

export function listEquipment(): EquipmentRow[] {
  return getDb()
    .prepare(
      `SELECT e.*, u.name AS user_name, s.name AS sector_name
         FROM equipment e
         LEFT JOIN users u ON u.id = e.user_id
         LEFT JOIN sectors s ON s.id = e.sector_id
        ORDER BY e.name`,
    )
    .all() as unknown as EquipmentRow[];
}

export function listEquipmentByCategory(category: EquipmentCategory): EquipmentRow[] {
  return getDb()
    .prepare(
      `SELECT e.*, u.name AS user_name, s.name AS sector_name
         FROM equipment e
         LEFT JOIN users u ON u.id = e.user_id
         LEFT JOIN sectors s ON s.id = e.sector_id
        WHERE e.category = ?
        ORDER BY e.name`,
    )
    .all(category) as unknown as EquipmentRow[];
}

export interface EquipmentSummary {
  total: number;
  emUso: number;
  livres: number;
  manutencao: number;
  defeito: number;
  descartados: number;
  notebooks: number;
  desktops: number;
}

/** Totais do inventário, opcionalmente restritos a uma categoria. */
export function getEquipmentSummary(category?: EquipmentCategory): EquipmentSummary {
  const rows = category ? listEquipmentByCategory(category) : listEquipment();
  return {
    total: rows.length,
    emUso: rows.filter((row) => row.status === "em_uso").length,
    livres: rows.filter((row) => row.status === "livre").length,
    manutencao: rows.filter((row) => row.status === "manutencao").length,
    defeito: rows.filter((row) => row.status === "defeito").length,
    descartados: rows.filter((row) => row.status === "descartado").length,
    notebooks: rows.filter((row) => row.type === "notebook").length,
    desktops: rows.filter((row) => row.type === "desktop").length,
  };
}

export interface EquipmentReport {
  total: number;
  inUse: number;
  maintenance: number;
  defective: number;
  discarded: number;
  withoutOwner: number;
  byCategory: Breakdown[];
  byStatus: Breakdown[];
  bySector: Breakdown[];
  byType: Breakdown[];
  items: EquipmentRow[];
}

/** Indicadores do inventário completo de equipamentos (todas as categorias). */
export function getEquipmentReport(): EquipmentReport {
  const items = listEquipment();
  const countBy = (pick: (item: EquipmentRow) => string) => {
    const totals = new Map<string, number>();
    for (const item of items) totals.set(pick(item), (totals.get(pick(item)) ?? 0) + 1);
    return [...totals.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));
  };
  const categoryLabel = (item: EquipmentRow) =>
    item.category === "computador"
      ? "Computadores"
      : item.category === "smartphone"
        ? "Smartphones"
        : item.category === "impressora"
          ? "Impressoras"
          : "Outros";

  return {
    total: items.length,
    inUse: items.filter((item) => item.status === "em_uso").length,
    maintenance: items.filter((item) => item.status === "manutencao").length,
    defective: items.filter((item) => item.status === "defeito").length,
    discarded: items.filter((item) => item.status === "descartado").length,
    withoutOwner: items.filter((item) => !item.user_id).length,
    byCategory: countBy(categoryLabel),
    byStatus: countBy((item) => equipmentStatusLabel(item.status)),
    bySector: countBy((item) => item.sector_name ?? "Sem setor"),
    byType: countBy((item) => equipmentTypeLabel(item.type)),
    items,
  };
}

/**
 * Equipamentos que o solicitante pode vincular ao chamado: os dele e os que ainda
 * não têm responsável definido no inventário.
 */
export function listEquipmentByUser(userId: number): EquipmentRow[] {
  return getDb()
    .prepare(
      `SELECT e.*, u.name AS user_name
         FROM equipment e
         LEFT JOIN users u ON u.id = e.user_id
        WHERE e.user_id = ? OR e.user_id IS NULL
        ORDER BY e.name`,
    )
    .all(userId) as unknown as EquipmentRow[];
}

const USER_SELECT = `
  SELECT u.id, u.name, u.login, u.email, u.sector_id, u.role, u.is_primary,
         u.team_id, u.photo_path, u.dashboard_mode, u.active, u.created_at,
         s.name AS sector_name
    FROM users u
    LEFT JOIN sectors s ON s.id = u.sector_id
`;

export function listSectors(): SectorRow[] {
  return getDb()
    .prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM users u WHERE u.sector_id = s.id) AS users_count
         FROM sectors s
        ORDER BY s.name`,
    )
    .all() as unknown as SectorRow[];
}

export function listStaff(): UserRow[] {
  return getDb()
    .prepare(`${USER_SELECT} WHERE u.role IN ('admin','agente') AND u.active = 1 ORDER BY u.name`)
    .all() as unknown as UserRow[];
}

export function listUsers(): UserRow[] {
  return getDb()
    .prepare(`${USER_SELECT} ORDER BY u.active DESC, u.name`)
    .all() as unknown as UserRow[];
}

export function listActiveRequesters(): UserRow[] {
  return getDb()
    .prepare(`${USER_SELECT} WHERE u.role = 'solicitante' AND u.active = 1 ORDER BY u.name`)
    .all() as unknown as UserRow[];
}

export interface Breakdown {
  label: string;
  value: number;
}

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

/** Conta ocorrências e devolve do maior para o menor, com empate alfabético. */
function tally(values: string[]): Breakdown[] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));
}

export function getDashboard(user: UserRow): DashboardData {
  const tickets = listTickets({
    requesterId: user.role === "solicitante" ? user.id : undefined,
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
export function getInventoryDashboard(): InventoryDashboard {
  const equipment = listEquipment();
  const supplies = listPrintSupplies();
  const categoryLabels: Record<string, string> = {
    computador: "Computadores",
    smartphone: "Smartphones",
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
    equipmentByCategory: ["Computadores", "Smartphones", "Impressoras", "Outros"].map(
      (label) => ({ label, value: categoryCounts.get(label) ?? 0 }),
    ),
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
export function listFormFields(
  includeHidden = true,
  scope: FormScope = "chamado",
): FormFieldRow[] {
  const db = getDb();
  const fields = db
    .prepare(
      `SELECT * FROM form_fields WHERE scope = ? ${includeHidden ? "" : "AND visible = 1"}
        ORDER BY position, id`,
    )
    .all(scope) as unknown as Array<Omit<FormFieldRow, "options">>;
  const options = db
    .prepare("SELECT field_id, value FROM form_field_options ORDER BY field_id, position")
    .all() as Array<{ field_id: number; value: string }>;

  const byField = new Map<number, string[]>();
  for (const option of options) {
    const list = byField.get(option.field_id) ?? [];
    list.push(option.value);
    byField.set(option.field_id, list);
  }

  return fields.map((field) => ({
    ...field,
    options: (byField.get(field.id) ?? []).join("\n"),
  }));
}

/** Respostas dos campos personalizados de um chamado, na ordem do formulário. */
export function listTicketFieldValues(ticketId: number): TicketFieldValue[] {
  return getDb()
    .prepare(
      `SELECT f.label AS label, v.value AS value
         FROM ticket_field_values v
         JOIN form_fields f ON f.id = v.field_id
        WHERE v.ticket_id = ? AND f.system = 0 AND trim(v.value) != ''
        ORDER BY f.position, f.id`,
    )
    .all(ticketId) as unknown as TicketFieldValue[];
}

/** Respostas dos campos personalizados de um equipamento, por id de campo. */
export function equipmentFieldValues(equipmentId: number): Record<number, string> {
  const rows = getDb()
    .prepare("SELECT field_id, value FROM equipment_field_values WHERE equipment_id = ?")
    .all(equipmentId) as Array<{ field_id: number; value: string }>;
  return Object.fromEntries(rows.map((row) => [row.field_id, row.value]));
}

/** Respostas dos campos personalizados de um insumo, por id de campo. */
export function supplyFieldValues(supplyId: number): Record<number, string> {
  const rows = getDb()
    .prepare("SELECT field_id, value FROM supply_field_values WHERE supply_id = ?")
    .all(supplyId) as Array<{ field_id: number; value: string }>;
  return Object.fromEntries(rows.map((row) => [row.field_id, row.value]));
}

export interface TimelineEntry {
  at: string;
  title: string;
  actor: string | null;
}

/**
 * Andamento do chamado para quem não vê SLA: abertura, respostas e mudanças de estado,
 * com data e hora. Notas internas ficam restritas à equipe de TI.
 */
export function listTimeline(ticketId: number, includeInternal: boolean): TimelineEntry[] {
  const db = getDb();
  const messages = db
    .prepare(
      `SELECT m.created_at AS at, m.internal AS internal, u.name AS actor
         FROM ticket_messages m
         JOIN users u ON u.id = m.author_id
        WHERE m.ticket_id = ? ${includeInternal ? "" : "AND m.internal = 0"}`,
    )
    .all(ticketId) as Array<{ at: string; internal: number; actor: string }>;
  const events = db
    .prepare(
      `SELECT e.created_at AS at, e.kind AS kind, e.detail AS detail, u.name AS actor
         FROM ticket_events e
         LEFT JOIN users u ON u.id = e.actor_id
        WHERE e.ticket_id = ? ${includeInternal ? "" : "AND e.kind != 'nota_interna'"}`,
    )
    .all(ticketId) as Array<{ at: string; kind: string; detail: string; actor: string | null }>;

  const entries: TimelineEntry[] = [];
  for (const message of messages) {
    entries.push({
      at: message.at,
      actor: message.actor,
      title: describeEvent(message.internal ? "nota_interna" : "resposta", ""),
    });
  }
  for (const event of events) {
    // Respostas já aparecem como mensagem; aqui ficam abertura, atribuição e alterações.
    if (event.kind === "resposta" || event.kind === "nota_interna") continue;
    entries.push({
      at: event.at,
      actor: event.actor,
      title: describeEvent(event.kind, event.detail),
    });
  }
  return entries.sort((a, b) => a.at.localeCompare(b.at));
}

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

/** Indicadores do período (em dias; 0 = todo o histórico) para a tela de relatórios. */
export function getReport(days: number): ReportData {
  const all = listTickets({ status: "todos", limit: 5000, order: "desc" });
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
export function listPrinters(): PrinterRow[] {
  return getDb()
    .prepare(
      `SELECT e.id, e.name, e.printer_kind AS kind, e.asset_tag, e.brand, e.model, e.location,
              e.notes, e.photo_path, e.created_at,
              CASE WHEN e.status = 'descartado' THEN 0 ELSE 1 END AS active,
              (SELECT COUNT(*) FROM print_supply_movements m WHERE m.printer_id = e.id) AS movements_count,
              (SELECT MAX(m.created_at) FROM print_supply_movements m WHERE m.printer_id = e.id) AS last_movement_at
         FROM equipment e
        WHERE e.category = 'impressora'
        ORDER BY active DESC, kind, name`,
    )
    .all() as unknown as PrinterRow[];
}

/** Respostas dos campos personalizados de uma impressora. */
export function printerFieldValues(printerId: number): Record<number, string> {
  const rows = getDb()
    .prepare("SELECT field_id, value FROM printer_field_values WHERE printer_id = ?")
    .all(printerId) as Array<{ field_id: number; value: string }>;
  return Object.fromEntries(rows.map((row) => [row.field_id, row.value]));
}

/** Saldo atual = entradas menos saídas do livro de movimentações. */
export function listPrintSupplies(): PrintSupplyRow[] {
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString();
  return getDb()
    .prepare(
      `SELECT s.*,
              COALESCE((SELECT SUM(CASE m.kind WHEN 'entrada' THEN m.quantity ELSE -m.quantity END)
                          FROM print_supply_movements m WHERE m.supply_id = s.id), 0) AS stock,
              (SELECT COUNT(*) FROM print_supply_movements m WHERE m.supply_id = s.id) AS movements_count,
              COALESCE((SELECT SUM(m.quantity) FROM print_supply_movements m
                         WHERE m.supply_id = s.id AND m.kind = 'saida' AND m.created_at >= ?), 0) AS used_30d
         FROM print_supplies s
        ORDER BY s.category, s.name`,
    )
    .all(cutoff) as unknown as PrintSupplyRow[];
}

/** Movimento ainda válido: nem foi desfeito, nem é o lançamento de desfazimento. */
export function isEffectiveMovement(movement: SupplyMovementRow): boolean {
  return !movement.reversed_at && !movement.reversal_of_id;
}

export function listSupplyMovements(options: { days?: number; limit?: number } = {}): SupplyMovementRow[] {
  const days = options.days ?? 0;
  const cutoff = days > 0 ? new Date(Date.now() - days * 864e5).toISOString() : null;
  const where = cutoff ? "WHERE m.created_at >= ?" : "";
  const params: Array<string | number> = cutoff ? [cutoff] : [];
  params.push(options.limit ?? 100);

  return getDb()
    .prepare(
      `SELECT m.*, s.name AS supply_name, s.category AS category, s.unit AS unit,
              p.name AS printer_name, u.name AS actor_name
         FROM print_supply_movements m
         JOIN print_supplies s ON s.id = m.supply_id
         LEFT JOIN equipment p ON p.id = m.printer_id
         LEFT JOIN users u ON u.id = m.actor_id
         ${where}
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT ?`,
    )
    .all(...params) as unknown as SupplyMovementRow[];
}

export interface PrintingOverview {
  printers: number;
  activePrinters: number;
  supplies: number;
  lowStock: PrintSupplyRow[];
  consumed30: number;
  movements30: number;
}

export function getPrintingOverview(): PrintingOverview {
  const printers = listPrinters();
  const supplies = listPrintSupplies();
  const movements = listSupplyMovements({ days: 30, limit: 100000 }).filter(
    isEffectiveMovement,
  );
  return {
    printers: printers.length,
    activePrinters: printers.filter((printer) => printer.active === 1).length,
    supplies: supplies.length,
    lowStock: supplies.filter((supply) => supply.stock <= supply.min_stock),
    consumed30: supplies.reduce((sum, supply) => sum + supply.used_30d, 0),
    movements30: movements.length,
  };
}

export interface PrintingReport {
  days: number;
  entries: number;
  exits: number;
  stockTotal: number;
  lowStock: PrintSupplyRow[];
  byCategory: Breakdown[];
  bySupply: Array<{
    name: string;
    category: string;
    unit: string;
    entries: number;
    exits: number;
    stock: number;
  }>;
  byPrinter: Array<{ name: string; kind: string; exits: number; movements: number; last_at: string | null }>;
  byMonth: Array<{ month: string; entries: number; exits: number }>;
  movements: SupplyMovementRow[];
}

/** Consumo e reposição de insumos no período (em dias; 0 = todo o histórico). */
export function getPrintingReport(days: number): PrintingReport {
  const movements = listSupplyMovements({ days, limit: 20000 }).filter(isEffectiveMovement);
  const supplies = listPrintSupplies();
  const printers = listPrinters();

  const entries = movements
    .filter((movement) => movement.kind === "entrada")
    .reduce((sum, movement) => sum + movement.quantity, 0);
  const exits = movements
    .filter((movement) => movement.kind === "saida")
    .reduce((sum, movement) => sum + movement.quantity, 0);

  const bySupply = supplies.map((supply) => {
    const own = movements.filter((movement) => movement.supply_id === supply.id);
    return {
      name: supply.name,
      category: supply.category,
      unit: supply.unit,
      entries: own
        .filter((movement) => movement.kind === "entrada")
        .reduce((sum, movement) => sum + movement.quantity, 0),
      exits: own
        .filter((movement) => movement.kind === "saida")
        .reduce((sum, movement) => sum + movement.quantity, 0),
      stock: supply.stock,
    };
  });

  const categoryExits = new Map<string, number>();
  for (const movement of movements) {
    if (movement.kind !== "saida") continue;
    const label = supplyCategoryLabel(movement.category);
    categoryExits.set(label, (categoryExits.get(label) ?? 0) + movement.quantity);
  }
  const byCategory = [...categoryExits.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));

  const byPrinter = printers
    .map((printer) => {
      const own = movements.filter((movement) => movement.printer_id === printer.id);
      return {
        name: printer.name,
        kind: printer.kind,
        movements: own.length,
        exits: own
          .filter((movement) => movement.kind === "saida")
          .reduce((sum, movement) => sum + movement.quantity, 0),
        last_at: own[0]?.created_at ?? null,
      };
    })
    .filter((printer) => printer.movements > 0)
    .sort((a, b) => b.exits - a.exits || a.name.localeCompare(b.name, "pt-BR"));

  const months = new Map<string, { entries: number; exits: number }>();
  for (const movement of movements) {
    const month = movement.created_at.slice(0, 7);
    const bucket = months.get(month) ?? { entries: 0, exits: 0 };
    if (movement.kind === "entrada") bucket.entries += movement.quantity;
    else bucket.exits += movement.quantity;
    months.set(month, bucket);
  }
  const byMonth = [...months.entries()]
    .map(([month, totals]) => ({ month, ...totals }))
    .sort((a, b) => b.month.localeCompare(a.month));

  return {
    days,
    entries,
    exits,
    stockTotal: supplies.reduce((sum, supply) => sum + supply.stock, 0),
    lowStock: supplies.filter((supply) => supply.stock <= supply.min_stock),
    byCategory,
    bySupply,
    byPrinter,
    byMonth,
    movements,
  };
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
