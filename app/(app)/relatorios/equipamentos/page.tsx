import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getEquipmentReport, type Breakdown } from "@/lib/queries";
import {
  Card,
  PageHeader,
  StatCard,
  buttonSecondary,
  buttonSuccess,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import {
  equipmentCategoryMeta,
  equipmentStatusLabel,
  equipmentTypeLabel,
  formatDateTime,
} from "@/lib/types";

function BreakdownTable({ title, hint, items }: { title: string; hint: string; items: Breakdown[] }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 px-5 py-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{hint}</p>
      </div>
      {items.length ? (
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.label} className="hover:bg-slate-50">
                <td className="px-5 py-2 text-slate-700">{item.label}</td>
                <td className="px-3 py-2 text-right font-medium text-slate-800">{item.value}</td>
                <td className="w-20 px-5 py-2 text-right text-xs text-slate-500">
                  {total ? `${Math.round((item.value / total) * 100)}%` : "0%"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="px-5 py-4 text-sm text-slate-500">Sem equipamentos cadastrados.</p>
      )}
    </Card>
  );
}

export default async function EquipmentReportPage() {
  await requireAdmin();
  const report = getEquipmentReport();

  return (
    <>
      <PageHeader
        title="Relatório de equipamentos"
        subtitle="Inventário completo: computadores, smartphones, impressoras e demais equipamentos."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/relatorios/equipamentos/exportar" className={buttonSuccess}>
              <Icon name="relatorio" className="h-4 w-4" />
              Baixar CSV
            </Link>
            <Link href="/relatorios" className={buttonSecondary}>
              <Icon name="voltar" className="h-4 w-4" />
              Relatórios
            </Link>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total de equipamentos"
          value={report.total}
          hint={`${report.inUse} em uso · ${report.withoutOwner} sem responsável`}
          icon="equipamentos"
          tone="sky"
        />
        <StatCard
          label="Em uso"
          value={report.inUse}
          hint="Vinculados a um responsável"
          icon="check"
          tone="emerald"
        />
        <StatCard
          label="Em manutenção"
          value={report.maintenance}
          hint={`${report.discarded} descartados`}
          icon="alerta"
          tone={report.maintenance ? "amber" : "slate"}
        />
        <StatCard
          label="Sem responsável"
          value={report.withoutOwner}
          hint="Disponíveis para vincular a chamados"
          icon="usuarios"
          tone="indigo"
        />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <BreakdownTable
          title="Por categoria"
          hint="Todos os equipamentos são registros únicos"
          items={report.byCategory}
        />
        <BreakdownTable title="Por situação" hint="Status atual do inventário" items={report.byStatus} />
        <BreakdownTable title="Por tipo" hint="Notebook, desktop, impressora e outros" items={report.byType} />
        <BreakdownTable title="Por setor" hint="Setor do responsável" items={report.bySector} />
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Inventário</h2>
            <p className="text-xs text-slate-500">
              {report.items.length} equipamentos em todas as categorias.
            </p>
          </div>
          <Link
            href="/relatorios/equipamentos/exportar"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Exportar lista completa
          </Link>
        </div>
        {report.items.length ? (
          <div className="table-scroll overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">Equipamento</th>
                  <th className="px-3 py-3">Categoria</th>
                  <th className="px-3 py-3">Responsável</th>
                  <th className="px-3 py-3">Setor</th>
                  <th className="px-3 py-3">Situação</th>
                  <th className="px-5 py-3">Cadastro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.items.map((item) => (
                  <tr key={item.id} className="align-top hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-800">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {[item.brand, item.model].filter(Boolean).join(" ") || "—"}
                        {item.asset_tag ? ` · ${item.asset_tag}` : ""}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {equipmentTypeLabel(item.type)}
                        {item.location ? ` · ${item.location}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {item.category === "impressora"
                        ? "Impressoras"
                        : (equipmentCategoryMeta(item.category)?.plural ?? "Outros")}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{item.user_name ?? "—"}</td>
                    <td className="px-3 py-3 text-slate-600">{item.sector_name ?? "—"}</td>
                    <td className="px-3 py-3 text-slate-600">
                      {equipmentStatusLabel(item.status)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                      {formatDateTime(item.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-6 text-sm text-slate-500">Nenhum equipamento cadastrado.</p>
        )}
      </Card>
    </>
  );
}
