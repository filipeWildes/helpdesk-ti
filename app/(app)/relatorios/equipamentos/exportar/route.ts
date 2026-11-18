import { getCurrentUser } from "@/lib/auth";
import { getEquipmentReport } from "@/lib/queries";
import {
  equipmentCategoryMeta,
  equipmentStatusLabel,
  equipmentTypeLabel,
  formatDateTime,
} from "@/lib/types";

export const dynamic = "force-dynamic";

function cell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

/** Exporta o inventário completo de equipamentos em CSV. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return new Response("Acesso restrito a administradores.", { status: 403 });
  }

  const report = getEquipmentReport();

  const header = [
    "Nome",
    "Categoria",
    "Tipo",
    "Patrimônio",
    "Série",
    "Marca",
    "Modelo",
    "Localização",
    "Responsável",
    "Setor",
    "Situação",
    "Cadastrado em",
  ];

  const rows = report.items.map((item) => [
    item.name,
    item.category === "impressora"
      ? "Impressoras"
      : (equipmentCategoryMeta(item.category)?.plural ?? "Outros"),
    equipmentTypeLabel(item.type),
    item.asset_tag,
    item.serial,
    item.brand,
    item.model,
    item.location,
    item.user_name ?? "",
    item.sector_name ?? "",
    equipmentStatusLabel(item.status),
    formatDateTime(item.created_at),
  ]);

  const csv = [header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n");

  return new Response(`\uFEFF${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="relatorio-equipamentos.csv"',
      "cache-control": "no-store",
    },
  });
}
