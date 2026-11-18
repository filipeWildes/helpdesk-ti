import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import {
  getDashboardLayout,
  getInventoryDashboard,
  getPrintingOverview,
  getPrintingReport,
  listPrintSupplies,
  type Breakdown,
  type InventoryDashboard,
} from "@/lib/queries";
import { dashboardAlertWidget, dashboardSummaryWidget, dashboardWidget } from "@/lib/dashboard";
import { DashboardGrid, type DashboardGridItem } from "@/components/dashboard-grid";
import { BreakdownCard, SupplyCard } from "@/components/dashboard-widgets";
import { PanelModeSwitch } from "@/components/panel-mode-switch";
import { PanelAlertItem, PanelAlerts, type PanelAlert } from "@/components/panel-alerts";
import { withoutDismissedAlerts } from "@/lib/alert-dismissal";
import {
  Card,
  PageHeader,
  StatCard,
  buttonSecondary,
  buttonSuccess,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import type { DashboardMode } from "@/lib/types";

const MONTH_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

function monthLabel(month: string): string {
  return MONTH_FORMAT.format(new Date(`${month}-01T12:00:00Z`)).replace(".", "");
}

export default async function SuppliesDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;
  const mode: DashboardMode = user.dashboard_mode ?? "ambos";
  const showSummary = mode !== "dashboard";
  const showDashboard = mode !== "resumo";
  const customizing = params.personalizar === "1" && (showSummary || showDashboard);

  const overview = getPrintingOverview();
  const report = getPrintingReport(30);
  const supplies = listPrintSupplies();
  const inventory = getInventoryDashboard();
  const layout = getDashboardLayout(user, "insumos");
  const summaryLayout = getDashboardLayout(user, "insumos", "summary");
  const alertLayout = getDashboardLayout(user, "insumos", "alerts");
  const stockTotal = supplies.reduce((sum, supply) => sum + supply.stock, 0);
  const alerts: PanelAlert[] = overview.lowStock.length
    ? [
        {
          key: "low-stock",
          tone: "warning",
          icon: "alerta",
          title: `${overview.lowStock.length} ${
            overview.lowStock.length === 1 ? "insumo abaixo do mínimo" : "insumos abaixo do mínimo"
          }`,
          description: overview.lowStock
            .map(
              (supply) =>
                `${supply.name} (saldo ${supply.stock}, mínimo ${supply.min_stock})`,
            )
            .join(" · "),
          href: "/admin/impressao/lista?estoque=baixo",
          actionLabel: "Ver itens abaixo do mínimo",
        },
      ]
    : [];

  const alertsByKey = new Map(alerts.map((alert) => [alert.key, alert]));
  const visibleAlerts = await withoutDismissedAlerts(
    alertLayout
      .filter((item) => item.visible)
      .flatMap((item) => {
        const alert = alertsByKey.get(item.key);
        return alert ? [alert] : [];
      }),
  );
  const alertItems: DashboardGridItem[] = alertLayout.flatMap((item) => {
    const widget = dashboardAlertWidget(item.key);
    const alert = alertsByKey.get(item.key);
    if (!widget || !alert) return [];
    return [
      {
        key: item.key,
        visible: item.visible,
        title: widget.title,
        hint: widget.hint,
        content: <PanelAlertItem alert={alert} />,
      },
    ];
  });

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
    if (key === "supplyStock") return <SupplyCard inventory={data} />;
    return <BreakdownCard title={title} hint={hint} items={breakdowns[key] ?? []} />;
  }

  const visible = layout
    .filter((item) => item.visible)
    .map((item) => ({ ...item, widget: dashboardWidget(item.key) }))
    .filter((item) => item.widget);

  const gridItems: DashboardGridItem[] = layout.flatMap((item) => {
    const widget = dashboardWidget(item.key);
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
            hint={`${overview.printers} impressoras no parque`}
            icon="impressao"
            tone="sky"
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
        subtitle="Resumo e dashboard do estoque de impressão. A lista completa fica em um painel próprio."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/relatorios/insumos" className={buttonSuccess}>
              <Icon name="relatorio" className="h-4 w-4" />
              Gerar relatórios
            </Link>
            {showSummary || showDashboard ? (
              <Link
                href={customizing ? "/admin/impressao" : "/admin/impressao?personalizar=1"}
                className={buttonSecondary}
              >
                <Icon name="editar" className="h-4 w-4" />
                {customizing ? "Concluir" : "Personalizar painel"}
              </Link>
            ) : null}
          </div>
        }
      />

      <div className="mb-5">
        <PanelModeSwitch mode={mode} />
      </div>

      {customizing && alertItems.length ? (
        <div className="mb-5">
          <DashboardGrid
            items={alertItems}
            scope="insumos"
            section="alerts"
            variant="alert"
          />
        </div>
      ) : (
        <PanelAlerts alerts={visibleAlerts} className="mb-5" />
      )}

      {showSummary ? (
        customizing ? (
          <DashboardGrid
            items={summaryGridItems}
            scope="insumos"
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
                href="/admin/impressao?personalizar=1"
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
        <div className={showSummary || alerts.length ? "mt-6" : ""}>
          {customizing ? (
            <DashboardGrid items={gridItems} scope="insumos" />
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
                  href="/admin/impressao?personalizar=1"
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
