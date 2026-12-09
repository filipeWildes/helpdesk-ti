import { getCurrentUser } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { getPrintingReport } from "@/lib/queries";
import {
  formatDateTime,
  supplyCategoryLabel,
  supplyUnitLabel,
} from "@/lib/types";

export const dynamic = "force-dynamic";

function cell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Exporta as movimentações de insumos em CSV (separador ; e BOM para o Excel).
 * O arquivo traz o histórico completo: o filtro de período da tela vale só para
 * a prévia na página, para o CSV nunca sair vazio por causa da janela escolhida.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "agente")) {
    return new Response("Acesso restrito à equipe de TI.", { status: 403 });
  }

  // Técnico exporta apenas as movimentações das filiais pelas quais responde.
  const scope = branchScope(user);
  const report = getPrintingReport(0, scope ? { branchIds: scope } : undefined);

  const header = [
    "Data",
    "Tipo",
    "Insumo",
    "Categoria",
    "Quantidade",
    "Unidade",
    "Impressora",
    "Responsável",
    "Observação",
  ];

  const rows = report.movements.map((movement) => [
    formatDateTime(movement.created_at),
    movement.kind === "entrada" ? "Entrada" : "Saída",
    movement.supply_name,
    supplyCategoryLabel(movement.category),
    movement.quantity,
    supplyUnitLabel(movement.unit),
    movement.printer_name ?? "",
    movement.actor_name ?? "",
    movement.notes,
  ]);

  const csv = [header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n");

  return new Response(`\uFEFF${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="relatorio-insumos-impressao.csv"',
      "cache-control": "no-store",
    },
  });
}
