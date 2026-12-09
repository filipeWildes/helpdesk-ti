import { getCurrentUser } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { getEquipmentReport } from "@/lib/queries";
import {
  equipmentCategoryMeta,
  equipmentStatusLabel,
  equipmentTypeLabel,
  formatDateTime,
} from "@/lib/types";
import { buildXlsx, xlsxResponse } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

function percent(value: number, total: number): string {
  return total ? `${Math.round((value / total) * 100)}%` : "0%";
}

/** Relatório de equipamentos em Excel, com logo e cores da empresa. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "agente")) {
    return new Response("Acesso restrito à equipe de TI.", { status: 403 });
  }

  const scope = branchScope(user);
  const report = getEquipmentReport(scope ? { branchIds: scope } : undefined);

  const summary = [
    ...report.byCategory.map((item) => ["Categoria", item.label, item.value, percent(item.value, report.total)]),
    ...report.byStatus.map((item) => ["Situação", item.label, item.value, percent(item.value, report.total)]),
    ...report.byType.map((item) => ["Tipo", item.label, item.value, percent(item.value, report.total)]),
    ...report.bySector.map((item) => ["Setor", item.label, item.value, percent(item.value, report.total)]),
  ];

  const buffer = buildXlsx([
    {
      name: "Equipamentos",
      title: "Relatório de equipamentos",
      subtitle: `HelpDesk TI · DBS${scope ? " · filiais da sua responsabilidade" : " · inventário completo"}`,
      meta: [
        `Total: ${report.total} · Em uso: ${report.inUse} · Manutenção: ${report.maintenance}`,
        `Defeito: ${report.defective} · Descartados: ${report.discarded} · Sem responsável: ${report.withoutOwner}`,
        `Emitido em ${formatDateTime(new Date().toISOString())}`,
      ],
      sections: [
        {
          heading: "Resumo por categoria, situação, tipo e setor",
          columns: ["Agrupamento", "Item", "Quantidade", "%"],
          widths: [22, 34, 12, 10],
          rows: summary,
          totalRow: ["Total", "Todos os agrupamentos", report.total, "100%"],
        },
        {
          heading: "Inventário",
          columns: [
            "Equipamento",
            "Marca",
            "Modelo",
            "Patrimônio",
            "Categoria",
            "Tipo",
            "Situação",
            "Responsável",
            "Setor",
            "Local",
            "Cadastro",
          ],
          widths: [30, 16, 18, 14, 16, 16, 14, 24, 20, 18, 18],
          rows: report.items.map((item) => [
            item.name,
            item.brand ?? "",
            item.model ?? "",
            item.asset_tag ?? "",
            item.category === "impressora"
              ? "Impressoras"
              : (equipmentCategoryMeta(item.category)?.plural ?? "Outros"),
            equipmentTypeLabel(item.type),
            equipmentStatusLabel(item.status),
            item.user_name ?? "",
            item.sector_name ?? "",
            item.location ?? "",
            formatDateTime(item.created_at),
          ]),
        },
      ],
    },
  ]);

  return xlsxResponse(buffer, "relatorio-equipamentos.xlsx");
}
