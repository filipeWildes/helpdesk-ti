import { getDb } from "./db";
import { notifyLiveChange } from "./live";

export type ActivityKind =
  | "chamado"
  | "mensagem"
  | "equipamento"
  | "estoque"
  | "usuario"
  | "setor"
  | "fila"
  | "insumo"
  | "sessao"
  | "sistema";

export const ACTIVITY_KINDS: Array<{ value: ActivityKind; label: string }> = [
  { value: "chamado", label: "Chamado" },
  { value: "mensagem", label: "Mensagem" },
  { value: "equipamento", label: "Equipamento" },
  { value: "estoque", label: "Estoque" },
  { value: "usuario", label: "Usuário" },
  { value: "setor", label: "Setor" },
  { value: "fila", label: "Fila" },
  { value: "insumo", label: "Insumo" },
  { value: "sessao", label: "Sessão" },
  { value: "sistema", label: "Sistema" },
];

export interface ActivityLogRow {
  id: number;
  kind: ActivityKind;
  action: string;
  actor_id: number | null;
  actor_name: string;
  user_id: number | null;
  user_name: string;
  ticket_id: number | null;
  equipment_id: number | null;
  equipment_name: string;
  team_id: number | null;
  team_name: string;
  priority: string;
  summary: string;
  detail: string;
  created_at: string;
}

export interface ActivityInput {
  kind: ActivityKind;
  action: string;
  summary: string;
  detail?: string;
  actorId?: number | null;
  actorName?: string;
  userId?: number | null;
  userName?: string;
  ticketId?: number | null;
  equipmentId?: number | null;
  equipmentName?: string;
  teamId?: number | null;
  teamName?: string;
  priority?: string;
}

/** Registra um evento no log geral sem interromper a operação principal em caso de falha. */
export function logActivity(input: ActivityInput): void {
  try {
    getDb()
      .prepare(
        `INSERT INTO activity_logs (
           kind, action, actor_id, actor_name, user_id, user_name, ticket_id,
           equipment_id, equipment_name, team_id, team_name, priority,
           summary, detail, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.kind,
        input.action,
        input.actorId ?? null,
        input.actorName ?? "",
        input.userId ?? null,
        input.userName ?? "",
        input.ticketId ?? null,
        input.equipmentId ?? null,
        input.equipmentName ?? "",
        input.teamId ?? null,
        input.teamName ?? "",
        input.priority ?? "",
        input.summary,
        input.detail ?? "",
        new Date().toISOString(),
      );
    // Avisa as telas conectadas que os dados mudaram (login/logout não conta).
    if (input.kind !== "sessao") notifyLiveChange(input.kind);
  } catch (error) {
    console.error("[log] não foi possível registrar atividade", error);
  }
}

export interface ActivityFilters {
  q?: string;
  kind?: string;
  action?: string;
  actorId?: number;
  userId?: number;
  equipmentId?: number;
  teamId?: number | "none";
  priority?: string;
  ticketId?: number;
  from?: string;
  to?: string;
  limit?: number;
}

export function listActivityLogs(filters: ActivityFilters = {}): ActivityLogRow[] {
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (filters.kind && filters.kind !== "todos") {
    where.push("kind = ?");
    params.push(filters.kind);
  }
  if (filters.action && filters.action !== "todas") {
    where.push("action = ?");
    params.push(filters.action);
  }
  if (filters.actorId) {
    where.push("actor_id = ?");
    params.push(filters.actorId);
  }
  if (filters.userId) {
    where.push("user_id = ?");
    params.push(filters.userId);
  }
  if (filters.equipmentId) {
    where.push("equipment_id = ?");
    params.push(filters.equipmentId);
  }
  if (filters.teamId === "none") {
    where.push("team_id IS NULL");
  } else if (filters.teamId) {
    where.push("team_id = ?");
    params.push(filters.teamId);
  }
  if (filters.priority) {
    where.push("priority = ?");
    params.push(filters.priority);
  }
  if (filters.ticketId) {
    where.push("ticket_id = ?");
    params.push(filters.ticketId);
  }
  if (filters.from) {
    where.push("created_at >= ?");
    params.push(filters.from);
  }
  if (filters.to) {
    where.push("created_at <= ?");
    params.push(filters.to);
  }
  if (filters.q) {
    const like = `%${filters.q}%`;
    where.push(
      "(summary LIKE ? OR detail LIKE ? OR actor_name LIKE ? OR user_name LIKE ? OR equipment_name LIKE ? OR team_name LIKE ?)",
    );
    params.push(like, like, like, like, like, like);
  }

  return getDb()
    .prepare(
      `SELECT * FROM activity_logs
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY created_at DESC, id DESC
        LIMIT ?`,
    )
    .all(...params, filters.limit ?? 200) as unknown as ActivityLogRow[];
}

export function listActivityActions(kind?: string): string[] {
  return (
    getDb()
      .prepare(
        `SELECT DISTINCT action FROM activity_logs
          ${kind ? "WHERE kind = ?" : ""}
          ORDER BY action`,
      )
      .all(...(kind ? [kind] : [])) as Array<{ action: string }>
  ).map((row) => row.action);
}
