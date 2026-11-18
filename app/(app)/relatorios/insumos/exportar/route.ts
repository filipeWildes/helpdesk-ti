import { getCurrentUser } from "@/lib/auth";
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

/** Exporta as movimentações de insumos do período em CSV (separador ; e BOM para o Excel). */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return new Response("Acesso restrito a administradores.", { status: 403 });
  }

  const requested = Number(new URL(request.url).searchParams.get("dias") ?? 30);
  const days = [7, 30, 90, 365, 0].includes(requested) ? requested : 30;
  const report = getPrintingReport(days);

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
