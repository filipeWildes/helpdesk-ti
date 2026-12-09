import { getCurrentUser } from "@/lib/auth";
import { ACTIVITY_KINDS, listActivityLogs } from "@/lib/activity";
import { formatDateTime } from "@/lib/types";
import { buildXlsx, xlsxResponse } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

function percent(value: number, total: number): string {
  return total ? `${Math.round((value / total) * 100)}%` : "0%";
}

/** Relatório do log geral em Excel, com logo e cores da empresa. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return new Response("Acesso restrito ao administrador.", { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const text = (key: string) => (params.get(key) ?? "").trim();
  const from = text("de");
  const to = text("ate");

  const logs = listActivityLogs({
    q: text("q"),
    kind: text("tipo"),
    from: from ? new Date(`${from}T00:00:00-03:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999-03:00`).toISOString() : undefined,
    limit: 5000,
  });

  const kindLabel = (value: string) =>
    ACTIVITY_KINDS.find((kind) => kind.value === value)?.label ?? value;

  const counts = new Map<string, number>();
  for (const log of logs) counts.set(kindLabel(log.kind), (counts.get(kindLabel(log.kind)) ?? 0) + 1);
  const summary = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
    .map(([label, value]) => [label, value, percent(value, logs.length)]);

  const buffer = buildXlsx([
    {
      name: "Log geral",
      title: "Relatório de log geral do sistema",
      subtitle: "HelpDesk TI · DBS",
      meta: [
        `Período: ${from || "início"} a ${to || "hoje"}`,
        `Eventos: ${logs.length}${logs.length === 5000 ? " (limite de 5.000 registros)" : ""}`,
        `Emitido em ${formatDateTime(new Date().toISOString())}`,
      ],
      sections: [
        {
          heading: "Resumo por tipo de evento",
          columns: ["Tipo", "Quantidade", "%"],
          widths: [28, 14, 10],
          rows: summary,
          totalRow: ["Total", logs.length, "100%"],
        },
        {
          heading: "Eventos registrados",
          columns: [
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
          ],
          widths: [18, 14, 18, 40, 40, 22, 10, 24, 24, 18],
          rows: logs.map((log) => [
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
          ]),
        },
      ],
    },
  ]);

  return xlsxResponse(buffer, "log-geral.xlsx");
}
