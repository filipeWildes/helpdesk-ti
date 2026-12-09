import { getCurrentUser } from "@/lib/auth";
import { ACTIVITY_KINDS, listActivityLogs } from "@/lib/activity";
import { formatDateTime } from "@/lib/types";

export const dynamic = "force-dynamic";

function cell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

/** Exporta o log geral em CSV (separador ; e BOM para o Excel), com os filtros da tela. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return new Response("Acesso restrito ao administrador.", { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const text = (key: string) => (params.get(key) ?? "").trim();
  const parseId = (key: string) => {
    const value = Number(text(key));
    return Number.isInteger(value) && value > 0 ? value : undefined;
  };
  const teamParam = text("fila");
  const from = text("de");
  const to = text("ate");

  const logs = listActivityLogs({
    q: text("q"),
    kind: text("tipo"),
    action: text("acao"),
    actorId: parseId("autor"),
    userId: parseId("usuario"),
    equipmentId: parseId("equipamento"),
    teamId: teamParam === "sem" ? "none" : parseId("fila"),
    priority: text("prioridade"),
    ticketId: parseId("chamado"),
    from: from ? new Date(`${from}T00:00:00-03:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999-03:00`).toISOString() : undefined,
    limit: 5000,
  });

  const kindLabel = (value: string) =>
    ACTIVITY_KINDS.find((kind) => kind.value === value)?.label ?? value;

  const header = [
    "Quando",
    "Tipo",
    "Ação",
    "Evento",
    "Detalhe",
    "Quem executou",
    "Chamado",
    "Equipamento",
    "Usuário afetado",
    "Fila",
    "Prioridade",
  ];

  const rows = logs.map((log) => [
    formatDateTime(log.created_at),
    kindLabel(log.kind),
    log.action,
    log.summary,
    log.detail,
    log.actor_name || "Sistema",
    log.ticket_id ? `#${log.ticket_id}` : "",
    log.equipment_name,
    log.user_name,
    log.team_name,
    log.priority,
  ]);

  const csv = [header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n");

  return new Response(`\uFEFF${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="log-geral.csv"',
      "cache-control": "no-store",
    },
  });
}
