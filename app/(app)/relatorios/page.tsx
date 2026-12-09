import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { Card, PageHeader, buttonPrimary, buttonSecondary } from "@/components/ui";
import { Icon } from "@/components/icons";

const REPORTS = [
  {
    href: "/relatorios/equipamentos",
    csv: "/relatorios/equipamentos/exportar",
    title: "Relatório de equipamentos",
    description:
      "Inventário completo de computadores, smartphones, impressoras e demais equipamentos, com totais por categoria, situação, tipo e setor.",
    icon: "equipamentos" as const,
  },
  {
    href: "/relatorios/chamados",
    csv: "/relatorios/chamados/exportar?dias=30",
    title: "Relatório de chamados",
    description:
      "Volume por status, prioridade, fila, categoria, setor e equipamento, além de SLA e tempos médios.",
    icon: "chamados" as const,
  },
  {
    href: "/relatorios/insumos",
    csv: "/relatorios/insumos/exportar?dias=30",
    title: "Relatório de insumos de impressão",
    description:
      "Entradas, saídas e saldo por insumo, consumo por impressora, movimento mensal e alertas de reposição.",
    icon: "impressao" as const,
  },
  {
    href: "/relatorios/logs",
    csv: "/relatorios/logs/exportar",
    title: "Relatório de log geral do sistema",
    description:
      "Todas as alterações registradas no sistema, com tipo, ação, pessoa e contexto, para auditoria.",
    icon: "relatorio" as const,
    adminOnly: true,
  },
];

export default async function ReportsHubPage() {
  const user = await requireStaff();
  const scoped = user.role === "agente";

  return (
    <>
      <PageHeader
        title="Relatórios"
        subtitle={
          scoped
            ? "Relatórios da sua filial. Abra o relatório desejado para gerar o Excel ou baixar o CSV."
            : "Todos os relatórios do sistema em um só lugar. Abra o relatório desejado para gerar o Excel ou baixar o CSV."
        }
      />

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold text-slate-900">Relatórios disponíveis</h2>
          <p className="text-xs text-slate-500">
            Cada relatório abre com as duas opções: Gerar relatório (Excel com a logo e as cores da
            empresa) e Exportar CSV (dados puros).
          </p>
        </div>
        <ul className="divide-y divide-slate-100">
          {REPORTS.filter((report) => !report.adminOnly || user.role === "admin").map((report) => (
            <li
              key={report.href}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 transition hover:bg-slate-50"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon name={report.icon} className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-slate-900">{report.title}</h3>
                <p className="mt-0.5 text-sm text-slate-600">{report.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={report.href} className={buttonPrimary}>
                  <Icon name="relatorio" className="h-4 w-4" />
                  Abrir relatório
                </Link>
                {/* Link do Next trata a resposta do CSV como página e trava o próximo download. */}
                <a href={report.csv} download className={buttonSecondary}>
                  <Icon name="relatorio" className="h-4 w-4" />
                  Baixar CSV
                </a>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <p className="mt-4 text-xs text-slate-500">
        Os relatórios consideram os últimos 30 dias por padrão e o período pode ser alterado dentro de
        cada relatório. O CSV de insumos traz o histórico completo de movimentações.
        {scoped
          ? " Como técnico, você vê apenas chamados, equipamentos e insumos das filiais pelas quais responde."
          : ""}
      </p>
    </>
  );
}
