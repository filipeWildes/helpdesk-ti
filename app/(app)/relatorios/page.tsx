import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getPrintingOverview, getReport } from "@/lib/queries";
import { Card, PageHeader, StatCard, buttonPrimary, buttonSecondary } from "@/components/ui";
import { Icon } from "@/components/icons";

const REPORTS = [
  {
    href: "/relatorios/equipamentos",
    csv: "/relatorios/equipamentos/exportar",
    title: "Relatório de equipamentos",
    description:
      "Inventário completo de computadores, smartphones, impressoras e demais equipamentos, com totais por categoria, situação, tipo e setor, além da exportação em CSV.",
    icon: "equipamentos" as const,
  },
  {
    href: "/relatorios/chamados",
    csv: "/relatorios/chamados/exportar?dias=30",
    title: "Relatório de chamados",
    description:
      "Volume por status, prioridade, fila, setor e equipamento, além de SLA, tempos médios e a exportação completa em CSV.",
    icon: "chamados" as const,
  },
  {
    href: "/relatorios/insumos",
    csv: "/relatorios/insumos/exportar?dias=30",
    title: "Relatório de insumos de impressão",
    description:
      "Entradas, saídas e saldo por insumo, consumo por impressora, movimento mensal e alertas de reposição, com exportação em CSV.",
    icon: "impressao" as const,
  },
];

export default async function ReportsHubPage() {
  await requireAdmin();
  const tickets = getReport(30);
  const printing = getPrintingOverview();

  return (
    <>
      <PageHeader
        title="Relatórios"
        subtitle="Todos os relatórios do sistema em um só lugar. Abra o relatório desejado ou baixe o CSV direto."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Chamados (30 dias)"
          value={tickets.total}
          hint={`${tickets.open} em aberto · ${tickets.compliance}% de SLA`}
          icon="chamados"
          tone="sky"
        />
        <StatCard
          label="Insumos cadastrados"
          value={printing.supplies}
          hint={`${printing.activePrinters} impressoras ativas`}
          icon="impressao"
          tone="indigo"
        />
        <StatCard
          label="Saídas de insumos (30 dias)"
          value={printing.consumed30}
          hint={`${printing.movements30} movimentações`}
          icon="filas"
          tone="emerald"
        />
        <StatCard
          label="Abaixo do mínimo"
          value={printing.lowStock.length}
          hint={printing.lowStock.length ? "Reposição necessária" : "Estoque dentro do planejado"}
          icon="alerta"
          tone={printing.lowStock.length ? "amber" : "slate"}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((report) => (
          <Card key={report.href} className="flex h-full flex-col p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon name={report.icon} className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-semibold text-slate-900">{report.title}</h2>
                <p className="mt-1 text-sm text-slate-600">{report.description}</p>
              </div>
            </div>
            <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Link href={report.href} className={buttonPrimary}>
                <Icon name="relatorio" className="h-4 w-4" />
                Abrir relatório
              </Link>
              <Link href={report.csv} className={buttonSecondary}>
                <Icon name="relatorio" className="h-4 w-4" />
                Baixar CSV
              </Link>
            </div>
          </Card>
        ))}
      </div>

      <p className="mt-4 text-xs text-slate-500">
        Os relatórios consideram os últimos 30 dias por padrão; o período pode ser alterado dentro de
        cada relatório antes de exportar.
      </p>
    </>
  );
}
