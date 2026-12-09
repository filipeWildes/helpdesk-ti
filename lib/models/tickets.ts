/**
 * Consultas de chamados, mensagens, eventos e linha do tempo.
 *
 * Camada Model — ver ARQUITETURA.md.
 */

import { getDb } from "../db";
import { branchIn, branchScope } from "../branch-scope";
import { describeEvent } from "../timeline";
import { type EventRow, type MessageRow, type TicketAttachment, type TicketDetail, type TicketListItem, type UserRow } from "../types";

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
         br.name AS branch_name,
         del.name AS deleted_by_name,
         (SELECT CASE WHEN ta.stored_name LIKE 'http%'
                        OR ta.stored_name LIKE '/uploads/%'
                      THEN ta.stored_name
                      ELSE '/uploads/' || ta.stored_name END
            FROM ticket_attachments ta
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
    LEFT JOIN branches br ON br.id = t.branch_id
    LEFT JOIN users del ON del.id = t.deleted_by
`;

export interface TicketFilters {
  status?: string;
  priority?: string;
  teamId?: number;
  assigneeId?: number;
  /** Somente chamados ainda sem responsável. */
  unassigned?: boolean;
  requesterId?: number;
  /** Esconde os chamados excluídos pelo solicitante (visão do próprio solicitante). */
  hideDeleted?: boolean;
  /** Somente os chamados excluídos (caixa de excluídos). */
  deletedOnly?: boolean;
  /** Recorta a caixa de excluídos para o usuário que excluiu os chamados. */
  deletedBy?: number;
  sectorId?: number;
  equipmentId?: number;
  /** Filial do chamado (botões de filial e filtro da lista). */
  branchId?: number;
  /** Recorte de filiais do técnico (`[]` não retorna nada). Ausente = sem recorte. */
  branchIds?: number[];
  q?: string;
  /** Rótulos dos quadros do painel, usados para abrir a lista já filtrada. */
  categoryName?: string;
  channelSlug?: string;
  requesterName?: string;
  sectorName?: string;
  equipmentName?: string;
  unreadFor?: number;
  /** Chamados que ninguém abriu ainda (marcação compartilhada do solicitante). */
  unreadAny?: boolean;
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
    } else if (filters.status === "em_curso") {
      // Recorte do menu lateral: chamados já assumidos, em andamento ou aguardando.
      where.push("t.status IN ('em_andamento','aguardando')");
    } else if (filters.status === "encerrados") {
      where.push("t.status IN ('resolvido','excluido','cancelado')");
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
  if (filters.hideDeleted) {
    where.push("t.deleted_by_requester = 0");
  }
  if (filters.deletedOnly) {
    where.push("t.deleted_by_requester = 1");
  }
  if (filters.deletedBy) {
    where.push("t.deleted_by = ?");
    params.push(filters.deletedBy);
  }
  if (filters.sectorId) {
    where.push("t.sector_id = ?");
    params.push(filters.sectorId);
  }
  if (filters.equipmentId) {
    where.push("t.equipment_id = ?");
    params.push(filters.equipmentId);
  }
  if (filters.branchId) {
    where.push("t.branch_id = ?");
    params.push(filters.branchId);
  }
  if (filters.branchIds) {
    const scope = branchIn("t.branch_id", filters.branchIds);
    where.push(scope.sql);
    params.push(...scope.params);
  }
  if (filters.q) {
    where.push("(t.subject LIKE ? OR t.description LIKE ? OR CAST(t.id AS TEXT) LIKE ?)");
    const like = `%${filters.q}%`;
    params.push(like, like, like);
  }
  if (filters.categoryName) {
    where.push("c.name = ? COLLATE NOCASE");
    params.push(filters.categoryName);
  }
  if (filters.channelSlug) {
    where.push("t.channel = ? COLLATE NOCASE");
    params.push(filters.channelSlug);
  }
  if (filters.requesterName) {
    where.push("r.name = ? COLLATE NOCASE");
    params.push(filters.requesterName);
  }
  if (filters.sectorName) {
    where.push("s.name = ? COLLATE NOCASE");
    params.push(filters.sectorName);
  }
  if (filters.equipmentName) {
    where.push("eq.name = ? COLLATE NOCASE");
    params.push(filters.equipmentName);
  }
  if (filters.unreadFor) {
    where.push(
      "NOT EXISTS (SELECT 1 FROM ticket_views v WHERE v.ticket_id = t.id AND v.user_id = ?)",
    );
    params.push(filters.unreadFor);
  }
  if (filters.unreadAny) {
    where.push("NOT EXISTS (SELECT 1 FROM ticket_views v WHERE v.ticket_id = t.id)");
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

export interface ReplyAlert {
  message_id: number;
  ticket_id: number;
  subject: string;
  author_name: string;
  body: string;
  created_at: string;
}

/**
 * Mensagens ainda não lidas que merecem faixa de alerta.
 * - Solicitante: respostas da equipe no próprio chamado.
 * - Equipe: mensagens de outros participantes nos chamados sob sua
 *   responsabilidade.
 * - Administrador: também as respostas do solicitante em qualquer chamado, mesmo
 *   os atribuídos a outro técnico, além dos chamados sem responsável.
 * Traz no máximo uma por chamado (a mais recente), da mais nova para a mais antiga.
 */

export function listUnreadReplyAlerts(user: UserRow, limit = 3): ReplyAlert[] {
  const requester = user.role === "solicitante";
  // Técnico: somente chamados das filiais pelas quais responde.
  const technician = branchScope(user);
  const technicianFilter = technician ? branchIn("t.branch_id", technician) : null;
  const scope = requester
    ? `t.requester_id = ?
       AND m.internal = 0
       AND a.role IN ('admin', 'agente')
       AND a.id <> t.requester_id`
    : technicianFilter
      ? `${technicianFilter.sql}
         AND m.internal = 0
         AND m.author_id <> ?`
      : `(t.assignee_id = ?${
           user.role === "admin" ? " OR t.assignee_id IS NULL OR a.role = 'solicitante'" : ""
         })
         AND m.author_id <> ?`;
  const scopeParams = requester
    ? [user.id, user.id]
    : technicianFilter
      ? [...technicianFilter.params, user.id, user.id]
      : [user.id, user.id, user.id];
  const rows = getDb()
    .prepare(
      `SELECT m.id AS message_id, m.ticket_id, t.subject, a.name AS author_name,
              m.body, m.created_at
         FROM ticket_messages m
         JOIN tickets t ON t.id = m.ticket_id
         JOIN users a ON a.id = m.author_id
    LEFT JOIN ticket_message_reads r ON r.user_id = ? AND r.ticket_id = m.ticket_id
        WHERE ${scope}
          AND m.id > COALESCE(r.last_message_id, 0)
          AND t.status NOT IN ('excluido', 'cancelado')
        ORDER BY m.id DESC
        LIMIT 60`,
    )
    .all(...scopeParams) as unknown as ReplyAlert[];

  const seen = new Set<number>();
  const latest: ReplyAlert[] = [];
  for (const row of rows) {
    if (seen.has(row.ticket_id)) continue;
    seen.add(row.ticket_id);
    latest.push(row);
    if (latest.length >= limit) break;
  }
  return latest;
}

/** Marca como lidas todas as mensagens do chamado para o usuário indicado. */

export function markTicketMessagesRead(userId: number, ticketId: number): void {
  getDb()
    .prepare(
      `INSERT INTO ticket_message_reads (user_id, ticket_id, last_message_id, updated_at)
       VALUES (?, ?, COALESCE((SELECT MAX(id) FROM ticket_messages WHERE ticket_id = ?), 0), ?)
       ON CONFLICT(user_id, ticket_id) DO UPDATE SET
         last_message_id = excluded.last_message_id,
         updated_at = excluded.updated_at`,
    )
    .run(userId, ticketId, ticketId, new Date().toISOString());
}

/**
 * Chamados ainda não lidos.
 * - Equipe: cada técnico tem a própria marcação de leitura.
 * - Solicitante: conta os próprios chamados que ninguém abriu ainda, para o
 *   contador do painel e o selo da lista falarem a mesma língua.
 */

export function countUnreadTickets(user: UserRow): number {
  if (user.role === "solicitante") {
        return (
      getDb()
        .prepare(
          `SELECT COUNT(*) AS total FROM tickets t
            WHERE t.requester_id = ?
              AND t.deleted_by_requester = 0
              AND NOT EXISTS (SELECT 1 FROM ticket_views v WHERE v.ticket_id = t.id)`,
        )
        .get(user.id) as { total: number }
    ).total;
  }
  // Técnico: apenas os chamados das filiais pelas quais responde.
  const scope = branchScope(user);
  if (scope) {
    const filter = branchIn("t.branch_id", scope);
    return (
      getDb()
        .prepare(
          `SELECT COUNT(*) AS total FROM tickets t
            WHERE ${filter.sql}
              AND NOT EXISTS (
                SELECT 1 FROM ticket_views v WHERE v.ticket_id = t.id AND v.user_id = ?
              )`,
        )
        .get(...filter.params, user.id) as { total: number }
    ).total;
  }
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

/**
 * Chamados em andamento ou aguardando resposta, contados para o atalho da lista no
 * menu lateral. O solicitante vê apenas os próprios chamados.
 */
export function countInProgressTickets(user: UserRow): number {
  const technician = branchScope(user);
  const scope = technician
    ? branchIn("t.branch_id", technician).sql
    : user.role === "solicitante"
      ? "t.requester_id = ? AND t.deleted_by_requester = 0"
      : "1";
  const params = technician
    ? branchIn("t.branch_id", technician).params
    : user.role === "solicitante"
      ? [user.id]
      : [];
  return (
    getDb()
      .prepare(
        `SELECT COUNT(*) AS total FROM tickets t
          WHERE t.status IN ('em_andamento','aguardando') AND ${scope}`,
      )
      .get(...params) as { total: number }
  ).total;
}

/**
 * Contador dos recortes de situação da lista (resolvidos e cancelados). O
 * solicitante conta apenas os próprios chamados, sem os que ele excluiu; a equipe e
 * o administrador contam todos, como faz a própria lista.
 */
export function countTicketsWithStatus(user: UserRow, status: "resolvido" | "cancelado"): number {
  const technician = branchScope(user);
  const scope = technician
    ? branchIn("t.branch_id", technician).sql
    : user.role === "solicitante"
      ? "t.requester_id = ? AND t.deleted_by_requester = 0"
      : "1";
  const params = technician
    ? branchIn("t.branch_id", technician).params
    : user.role === "solicitante"
      ? [user.id]
      : [];
  return (
    getDb()
      .prepare(`SELECT COUNT(*) AS total FROM tickets t WHERE t.status = ? AND ${scope}`)
      .get(status, ...params) as { total: number }
  ).total;
}

/**
 * Contador da caixa de excluídos: cada usuário conta a própria caixa e o
 * administrador conta a de todos, igual à página `/chamados/excluidos`.
 */
export function countDeletedTickets(user: UserRow): number {
  const scope = user.role === "admin" ? "1" : "t.deleted_by = ?";
  const params: Array<string | number> = user.role === "admin" ? [] : [user.id];
  return (
    getDb()
      .prepare(`SELECT COUNT(*) AS total FROM tickets t WHERE t.deleted_by_requester = 1 AND ${scope}`)
      .get(...params) as { total: number }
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

/**
 * Chamados já abertos por qualquer pessoa. Usado pelo solicitante, que não tem
 * marcação individual: para ele o chamado deixa de ser novo assim que a equipe
 * (ou ele próprio) abre o detalhe.
 */

export function viewedTicketIdsAny(ticketIds: number[]): Set<number> {
  if (!ticketIds.length) return new Set();
  const placeholders = ticketIds.map(() => "?").join(",");
  const rows = getDb()
    .prepare(
      `SELECT DISTINCT ticket_id FROM ticket_views WHERE ticket_id IN (${placeholders})`,
    )
    .all(...ticketIds) as Array<{ ticket_id: number }>;
  return new Set(rows.map((row) => row.ticket_id));
}

export function getLastVisibleTicketId(user: UserRow): number {
  if (user.role === "solicitante") return 0;
  const technician = branchScope(user);
  const filter = technician ? branchIn("t.branch_id", technician) : null;
  const scope = filter ? `WHERE ${filter.sql}` : "";
  const params = filter ? filter.params : [];
  return (
    getDb()
      .prepare(`SELECT COALESCE(MAX(t.id), 0) AS lastId FROM tickets t ${scope}`)
      .get(...params) as { lastId: number }
  ).lastId;
}

/**
 * Reabre um chamado excluído pelo solicitante. Ele volta a aparecer na lista
 * normal, ativo, sem a marcação de exclusão e sem as datas de encerramento.
 */
export function restoreDeletedTicket(id: number): boolean {
  const result = getDb()
    .prepare(
      `UPDATE tickets
          SET status = 'aberto',
              deleted_by_requester = 0,
              deleted_at = NULL,
              deleted_by = NULL,
              resolved_at = NULL,
              closed_at = NULL,
              updated_at = ?
        WHERE id = ? AND deleted_by_requester = 1`,
    )
    .run(new Date().toISOString(), id);
  return Number(result.changes) > 0;
}

/**
 * Apaga o chamado em definitivo. Mensagens, eventos, anexos e marcações de
 * leitura saem junto pela cascata do banco; os arquivos dos anexos são
 * removidos pelo controller, que os coleta antes.
 */
export function purgeTicket(id: number): boolean {
  const result = getDb().prepare("DELETE FROM tickets WHERE id = ?").run(id);
  return Number(result.changes) > 0;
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
