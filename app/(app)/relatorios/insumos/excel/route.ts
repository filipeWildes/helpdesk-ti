import { getCurrentUser } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { getPrintingReport } from "@/lib/queries";
import {
  formatDateTime,
  printerKindLabel,
  supplyCategoryLabel,
  supplyUnitLabel,
} from "@/lib/types";
import { buildXlsx, xlsxResponse } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

const PERIODS: Record<number, string> = {
  7: "Últimos 7 dias",
  30: "Últimos 30 dias",
  90: "Últimos 90 dias",
  365: "Últimos 12 meses",
  0: "Todo o histórico",
};

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function monthLabel(month: string): string {
  const [year, value] = month.split("-");
  return `${MONTHS[Number(value) - 1] ?? value}/${year}`;
}

function percent(value: number, total: number): string {
  return total ? `${Math.round((value / total) * 100)}%` : "0%";
}

/** Relatório de insumos em Excel, com logo e cores da empresa. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "agente")) {
    return new Response("Acesso restrito à equipe de TI.", { status: 403 });
  }

  const requested = Number(new URL(request.url).searchParams.get("dias") ?? 30);
  const days = requested in PERIODS ? requested : 30;
  const scope = branchScope(user);
  const report = getPrintingReport(days, scope ? { branchIds: scope } : undefined);

  const exitsTotal = report.byCategory.reduce((sum, item) => sum + item.value, 0);

  const buffer = buildXlsx([
    {
      name: "Resumo",
      title: "Relatório de insumos de impressão",
      subtitle: `HelpDesk TI · DBS${scope ? " · filiais da sua responsabilidade" : ""}`,
      meta: [
        `Período: ${PERIODS[days]}`,
        `Entradas: ${report.entries} · Saídas: ${report.exits} · Saldo total: ${report.stockTotal}`,
        `Insumos para reposição: ${report.lowStock.length}`,
        `Emitido em ${formatDateTime(new Date().toISOString())}`,
      ],
      sections: [
        {
          heading: "Saídas por categoria",
          columns: ["Categoria", "Quantidade", "%"],
          widths: [34, 14, 10],
          rows: report.byCategory.map((item) => [
            item.label,
            item.value,
            percent(item.value, exitsTotal),
          ]),
          totalRow: ["Total", exitsTotal, "100%"],
        },
        {
          heading: "Consumo por insumo",
          columns: ["Insumo", "Categoria", "Unidade", "Entradas", "Saídas", "Saldo", "Mínimo"],
          widths: [34, 18, 14, 12, 12, 12, 12],
          rows: report.bySupply.map((supply) => [
            supply.name,
            supplyCategoryLabel(supply.category),
            supplyUnitLabel(supply.unit),
            supply.entries,
            supply.exits,
            supply.stock,
            supply.min_stock,
          ]),
        },
        {
          heading: "Consumo por impressora",
          columns: ["Impressora", "Tipo", "Saídas", "Última saída"],
          widths: [34, 18, 12, 20],
          rows: report.byPrinter.map((printer) => [
            printer.name,
            printerKindLabel(printer.kind),
            printer.exits,
            printer.last_at ? formatDateTime(printer.last_at) : "",
          ]),
        },
        {
          heading: "Movimento por mês",
          columns: ["Mês", "Entradas", "Saídas"],
          widths: [16, 14, 14],
          rows: report.byMonth.map((month) => [monthLabel(month.month), month.entries, month.exits]),
        },
        {
          heading: "Reposição necessária",
          columns: ["Insumo", "Categoria", "Saldo", "Mínimo"],
          widths: [34, 18, 12, 12],
          rows: report.lowStock.map((supply) => [
            supply.name,
            supplyCategoryLabel(supply.category),
            supply.stock,
            supply.min_stock,
          ]),
        },
      ],
    },
    {
      name: "Movimentações",
      title: "Movimentações de insumos",
      subtitle: `HelpDesk TI · DBS · ${PERIODS[days]}`,
      sections: [
        {
          heading: "Entradas e saídas do período",
          columns: [
            "Data",
            "Tipo",
            "Insumo",
            "Quantidade",
            "Unidade",
            "Impressora",
            "Setor",
            "Solicitante",
            "Responsável",
            "Observação",
          ],
          widths: [18, 12, 30, 12, 14, 22, 18, 22, 22, 34],
          rows: report.movements.map((movement) => [
            formatDateTime(movement.created_at),
            movement.kind === "entrada" ? "Entrada" : "Saída",
            movement.supply_name,
            movement.quantity,
            supplyUnitLabel(movement.unit),
            movement.printer_name ?? "",
            movement.sector_name ?? "",
            movement.requester_name ?? "",
            movement.actor_name ?? "",
            movement.notes || "",
          ]),
        },
      ],
    },
  ]);

  return xlsxResponse(buffer, "relatorio-insumos.xlsx");
}
