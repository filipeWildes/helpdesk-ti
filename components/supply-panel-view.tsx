import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import {
  getDashboardLayout,
  getInventoryDashboard,
  getPrintingOverview,
  getPrintingReport,
  listPrintSupplies,
  type Breakdown,
  type InventoryDashboard,
} from "@/lib/queries";
import { dashboardSummaryWidget, dashboardWidget } from "@/lib/dashboard";
import { supplyBreakdownHref } from "@/lib/dashboard-links";
import { supplyAreaConfig } from "@/lib/supply-area";
import { DashboardGrid, type DashboardGridItem } from "@/components/dashboard-grid";
import { BreakdownCard, SupplyCard } from "@/components/dashboard-widgets";

import {
  Card,
  PageHeader,
  StatCard,
  buttonSecondary,
  buttonSuccess,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import type { SupplyArea } from "@/lib/types";

const MONTH_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

function monthLabel(month: string): string {
  return MONTH_FORMAT.format(new Date(`${month}-01T12:00:00Z`)).replace(".", "");
}

/** Painel de insumos de uma área: resumo, quadros e personalização. */
export async function SupplyPanelView({
  area,
  params,
}: {
  area: SupplyArea;
  params: Record<string, string | string[] | undefined>;
}) {
  const user = await requireStaff();
  const config = supplyAreaConfig(area);
  const isPrinting = area === "impressao";
  const scope = config.dashboardScope;
  // Técnico: painel restrito às filiais pelas quais responde.
  const branchIds = branchScope(user);
  const options = { area, ...(branchIds ? { branchIds } : {}) };
  // O painel mostra sempre o resumo e os quadros; a antiga barra de exibição saiu.
  const showSummary = true;
  const showDashboard = true;
  const customizing = params.personalizar === "1";

  const overview = getPrintingOverview(options);
  const report = getPrintingReport(30, options);
  const supplies = listPrintSupplies(options);
  const inventory = getInventoryDashboard(options);
  const layout = getDashboardLayout(user, scope);
  const summaryLayout = getDashboardLayout(user, scope, "summary");
  const stockTotal = supplies.reduce((sum, supply) => sum + supply.stock, 0);

  const breakdowns: Record<string, Breakdown[]> = {
    supplyCategory: report.byCategory,
    supplyPrinter: report.byPrinter.map((printer) => ({
      label: printer.name,
      value: printer.exits,
    })),
    supplyMonthly: report.byMonth.map((month) => ({
      label: monthLabel(month.month),
      value: month.entries + month.exits,
    })),
    supplyBalance: supplies
      .map((supply) => ({ label: supply.name, value: supply.stock }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR")),
  };

  function widgetContent(key: string, title: string, hint: string, data: InventoryDashboard) {
    if (key === "supplyStock") return <SupplyCard inventory={data} area={area} />;
    return (
      <BreakdownCard
        title={title}
        hint={hint}
        items={breakdowns[key] ?? []}
        hrefFor={(label) => supplyBreakdownHref(key, label, area)}
      />
    );
  }

  const visible = layout
    .filter((item) => item.visible)
    .map((item) => ({ ...item, widget: dashboardWidget(item.key, scope) }))
    .filter((item) => item.widget);

  const gridItems: DashboardGridItem[] = layout.flatMap((item) => {
    const widget = dashboardWidget(item.key, scope);
    if (!widget) return [];
    return [
      {
        key: item.key,
        visible: item.visible,
        title: widget.title,
        hint: widget.hint,
        content: widgetContent(item.key, widget.title, widget.hint, inventory),
      },
    ];
  });

  function summaryContent(key: string) {
    switch (key) {
      case "summarySupplies":
        return (
          <StatCard
            label="Insumos cadastrados"
            value={supplies.length}
            hint={
              isPrinting
                ? `${overview.printers} impressoras no parque`
                : "Itens de informática no estoque"
            }
            icon="impressao"
            tone="sky"
            href={config.listPath}
          />
        );
      case "summarySuppliesLow":
        return (
          <StatCard
            label="Abaixo do mínimo"
            value={overview.lowStock.length}
            hint={
              overview.lowStock.length
                ? overview.lowStock.map((supply) => supply.name).join(", ")
                : "Estoque dentro do planejado"
            }
            icon="alerta"
            tone={overview.lowStock.length ? "amber" : "emerald"}
            href={`${config.listPath}?estoque=baixo`}
          />
        );
      case "summarySuppliesExits":
        return (
          <StatCard
            label="Saídas em 30 dias"
            value={overview.consumed30}
            hint={`${overview.movements30} movimentações no período`}
            icon="relatorio"
            tone="indigo"
            href={`${config.movementsPath}?tipo=saida&area=${config.area}`}
          />
        );
      case "summarySuppliesBalance":
        return (
          <StatCard
            label="Saldo em estoque"
            value={stockTotal}
            hint="Somatório das entradas e saídas"
            icon="filas"
            tone="emerald"
            href={config.listPath}
          />
        );
      default:
        return null;
    }
  }

  const summaryVisible = summaryLayout
    .filter((item) => item.visible && dashboardSummaryWidget(item.key))
    .map((item) => ({ ...item, widget: dashboardSummaryWidget(item.key)! }));

  const summaryGridItems: DashboardGridItem[] = summaryLayout.flatMap((item) => {
    const widget = dashboardSummaryWidget(item.key);
    const content = summaryContent(item.key);
    if (!widget || !content) return [];
    return [
      {
        key: item.key,
        visible: item.visible,
        title: widget.title,
        hint: widget.hint,
        content,
      },
    ];
  });

  return (
    <>
      <PageHeader
        title="Painel de insumos"
        subtitle={`Resumo e dashboard do estoque de ${config.noun}. A lista completa fica em um painel próprio.`}
        action={
          <div className="flex flex-wrap gap-2">
            {user.role === "admin" && isPrinting ? (
              <Link href="/relatorios/insumos" className={buttonSuccess}>
                <Icon name="relatorio" className="h-4 w-4" />
                Gerar relatórios
              </Link>
            ) : null}
            {showSummary || showDashboard ? (
              <Link
                href={customizing ? config.panelPath : `${config.panelPath}?personalizar=1`}
                className={buttonSecondary}
              >
                <Icon name="editar" className="h-4 w-4" />
                {customizing ? "Concluir" : "Personalizar painel"}
              </Link>
            ) : null}
          </div>
        }
      />

      {showSummary ? (
        customizing ? (
          <DashboardGrid
            items={summaryGridItems}
            scope={scope}
            section="summary"
            variant="summary"
            columns={4}
          />
        ) : summaryVisible.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryVisible.map(({ key }) => (
              <div key={key} className="h-full">
                {summaryContent(key)}
              </div>
            ))}
          </div>
        ) : (
          <Card className="p-6">
            <p className="text-sm text-slate-600">
              Todos os resumos estão ocultos.{" "}
              <Link
                href={`${config.panelPath}?personalizar=1`}
                className="font-medium text-indigo-600 hover:text-indigo-500"
              >
                Personalize o painel
              </Link>{" "}
              para mostrar os indicadores.
            </p>
          </Card>
        )
      ) : null}

      {showDashboard ? (
        <div className={showSummary ? "mt-6" : ""}>
          {customizing ? (
            <DashboardGrid items={gridItems} scope={scope} showHint={!showSummary} />
          ) : visible.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map(({ key, widget }) => (
                <div key={key} className="h-full">
                  {widgetContent(key, widget!.title, widget!.hint, inventory)}
                </div>
              ))}
            </div>
          ) : (
            <Card className="p-6">
              <p className="text-sm text-slate-600">
                Todos os quadros estão ocultos.{" "}
                <Link
                  href={`${config.panelPath}?personalizar=1`}
                  className="font-medium text-indigo-600 hover:text-indigo-500"
                >
                  Personalize o painel
                </Link>{" "}
                para mostrar o que precisa acompanhar.
              </p>
            </Card>
          )}
        </div>
      ) : null}
    </>
  );
}
