import { getCurrentUser } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { getReport, optionName } from "@/lib/queries";
import { formatDateTime } from "@/lib/types";

export const dynamic = "force-dynamic";

function cell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

/** Exporta os chamados do período em CSV (separador ; e BOM para o Excel). */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "agente")) {
    return new Response("Acesso restrito à equipe de TI.", { status: 403 });
  }

  const requested = Number(new URL(request.url).searchParams.get("dias") ?? 30);
  const days = [7, 30, 90, 365, 0].includes(requested) ? requested : 30;
  // Técnico exporta apenas os chamados das filiais pelas quais responde.
  const scope = branchScope(user);
  const report = getReport(days, scope ? { branchIds: scope } : undefined);

  const header = [
    "Número",
    "Assunto",
    "Status",
    "Prioridade",
    "Canal",
    "Fila",
    "Categoria",
    "Setor",
    "Solicitante",
    "Responsável",
    "Equipamento",
    "Aberto em",
    "Primeira resposta",
    "Resolvido em",
  ];

  const rows = report.tickets.map((ticket) => [
    ticket.id,
    ticket.subject,
    ticket.status,
    optionName("prioridade", ticket.priority),
    optionName("canal", ticket.channel),
    ticket.team_name ?? "Sem fila",
    ticket.category_name ?? "",
    ticket.sector_name ?? "",
    ticket.requester_name,
    ticket.assignee_name ?? "",
    ticket.equipment_name ?? "",
    formatDateTime(ticket.created_at),
    formatDateTime(ticket.first_response_at),
    formatDateTime(ticket.resolved_at ?? ticket.closed_at),
  ]);

  const csv = [header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n");

  return new Response(`\uFEFF${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="relatorio-chamados.csv"',
      "cache-control": "no-store",
    },
  });
}
