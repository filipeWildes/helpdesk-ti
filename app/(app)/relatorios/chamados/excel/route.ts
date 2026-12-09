import { getCurrentUser } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { getReport, optionName } from "@/lib/queries";
import { STATUS_LABELS, formatDateTime } from "@/lib/types";
import { buildXlsx, xlsxResponse } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

const PERIODS: Record<number, string> = {
  7: "Últimos 7 dias",
  30: "Últimos 30 dias",
  90: "Últimos 90 dias",
  365: "Últimos 12 meses",
  0: "Todo o histórico",
};

function percent(value: number, total: number): string {
  return total ? `${Math.round((value / total) * 100)}%` : "0%";
}

function minutes(value: number | null): string {
  if (value === null) return "—";
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return hours ? `${hours}h ${rest}min` : `${rest}min`;
}

/** Relatório de chamados em Excel, com logo e cores da empresa. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "agente")) {
    return new Response("Acesso restrito à equipe de TI.", { status: 403 });
  }

  const requested = Number(new URL(request.url).searchParams.get("dias") ?? 30);
  const days = requested in PERIODS ? requested : 30;
  const scope = branchScope(user);
  const report = getReport(days, scope ? { branchIds: scope } : undefined);

  const summary = [
    ...report.byStatus.map((item) => ["Status", item.label, item.value, percent(item.value, report.total)]),
    ...report.byPriority.map((item) => ["Prioridade", item.label, item.value, percent(item.value, report.total)]),
    ...report.byCategory.map((item) => ["Categoria", item.label, item.value, percent(item.value, report.total)]),
    ...report.byTeam.map((item) => ["Fila", item.label, item.value, percent(item.value, report.total)]),
    ...report.byChannel.map((item) => ["Canal", item.label, item.value, percent(item.value, report.total)]),
    ...report.bySector.map((item) => ["Setor", item.label, item.value, percent(item.value, report.total)]),
    ...report.byEquipment.map((item) => ["Equipamento", item.label, item.value, percent(item.value, report.total)]),
  ];

  const buffer = buildXlsx([
    {
      name: "Chamados",
      title: "Relatório de chamados",
      subtitle: `HelpDesk TI · DBS${scope ? " · filiais da sua responsabilidade" : ""}`,
      meta: [
        `Período: ${PERIODS[days]}`,
        `Total de chamados: ${report.total} · Abertos: ${report.open} · Resolvidos: ${report.resolved}`,
        `SLA cumprido: ${report.compliance}% · 1ª resposta média: ${minutes(
          report.avgFirstResponse,
        )} · Resolução média: ${minutes(report.avgResolution)}`,
        `Emitido em ${formatDateTime(new Date().toISOString())}`,
      ],
      sections: [
        {
          heading: "Resumo por categoria, status e demais agrupamentos",
          columns: ["Agrupamento", "Item", "Quantidade", "%"],
          widths: [22, 34, 12, 10],
          rows: summary,
          totalRow: ["Total", "Todos os agrupamentos", report.total, "100%"],
        },
        {
          heading: "Detalhe dos chamados do período",
          columns: [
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
          ],
          widths: [10, 40, 14, 14, 14, 18, 18, 18, 22, 22, 22, 18, 18, 18],
          rows: report.tickets.map((ticket) => [
            ticket.id,
            ticket.subject,
            STATUS_LABELS[ticket.status] ?? ticket.status,
            optionName("prioridade", ticket.priority),
            optionName("canal", ticket.channel),
            ticket.team_name ?? "Sem fila",
            ticket.category_name ?? "Não classificada",
            ticket.sector_name ?? "Sem setor",
            ticket.requester_name,
            ticket.assignee_name ?? "",
            ticket.equipment_name ?? "",
            formatDateTime(ticket.created_at),
            formatDateTime(ticket.first_response_at),
            formatDateTime(ticket.resolved_at ?? ticket.closed_at),
          ]),
        },
      ],
    },
  ]);

  return xlsxResponse(buffer, "relatorio-chamados.xlsx");
}
