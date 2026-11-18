import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import {
  getDashboardLayout,
  getEquipmentReport,
  getEquipmentSummary,
  listEquipment,
  type Breakdown,
} from "@/lib/queries";
import { dashboardAlertWidget, dashboardSummaryWidget, dashboardWidget } from "@/lib/dashboard";
import { DashboardGrid, type DashboardGridItem } from "@/components/dashboard-grid";
import { BreakdownCard } from "@/components/dashboard-widgets";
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

export default async function EquipmentDashboardPage({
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

  const report = getEquipmentReport();
  const total = getEquipmentSummary();
  const computers = getEquipmentSummary("computador");
  const smartphones = getEquipmentSummary("smartphone");
  const others = getEquipmentSummary("outro");
  const printers = listEquipment().filter((item) => item.category === "impressora").length;
  const layout = getDashboardLayout(user, "equipamentos");
  const summaryLayout = getDashboardLayout(user, "equipamentos", "summary");
  const alertLayout = getDashboardLayout(user, "equipamentos", "alerts");

  const attention = report.maintenance + report.defective;
  const alerts: PanelAlert[] =
    attention > 0
      ? [
          {
            key: "equipment-attention",
            tone: report.defective > 0 ? "danger" : "warning",
            icon: report.defective > 0 ? "alerta" : "equipamentos",
            title: `${attention} ${
              attention === 1
                ? "equipamento em manutenção ou com defeito"
                : "equipamentos em manutenção ou com defeito"
            }`,
            description: `${report.maintenance} em manutenção · ${report.defective} com defeito`,
            href: "/admin/equipamentos/lista",
            actionLabel: "Ver equipamentos",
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
    equipmentStatus: report.byStatus,
    equipmentCategory: report.byCategory,
    equipmentSector: report.bySector,
    equipmentType: report.byType,
  };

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
        content: (
          <BreakdownCard
            title={widget.title}
            hint={widget.hint}
            items={breakdowns[item.key] ?? []}
          />
        ),
      },
    ];
  });

  function summaryContent(key: string) {
    switch (key) {
      case "summaryEquipmentTotal":
        return (
          <StatCard
            label="Total no inventário"
            value={total.total}
            hint={`${total.emUso} em uso · ${total.livres} livres · ${total.manutencao} em manutenção · ${total.defeito} com defeito`}
            icon="equipamentos"
            tone="sky"
          />
        );
      case "summaryEquipmentComputers":
        return (
          <StatCard
            label="Computadores"
            value={computers.total}
            hint={`${computers.notebooks} notebooks · ${computers.desktops} desktops`}
            icon="equipamentos"
            tone="indigo"
          />
        );
      case "summaryEquipmentSmartphones":
        return (
          <StatCard
            label="Smartphones"
            value={smartphones.total}
            hint={`${smartphones.emUso} em uso · ${smartphones.livres} livres`}
            icon="celular"
            tone="emerald"
          />
        );
      case "summaryEquipmentOthers":
        return (
          <StatCard
            label="Impressoras e outros"
            value={printers + others.total}
            hint={`${printers} impressoras · ${others.total} itens em Outros`}
            icon="impressao"
            tone="slate"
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
        title="Painel de equipamentos"
        subtitle="Resumo e dashboard do inventário de TI. A lista completa fica em um painel próprio."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/relatorios/equipamentos" className={buttonSuccess}>
              <Icon name="relatorio" className="h-4 w-4" />
              Gerar relatórios
            </Link>
            {showSummary || showDashboard ? (
              <Link
                href={customizing ? "/admin/equipamentos" : "/admin/equipamentos?personalizar=1"}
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
            scope="equipamentos"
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
            scope="equipamentos"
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
                href="/admin/equipamentos?personalizar=1"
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
            <DashboardGrid items={gridItems} scope="equipamentos" />
          ) : visible.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map(({ key, widget }) => (
                <div key={key} className="h-full">
                  <BreakdownCard
                    title={widget!.title}
                    hint={widget!.hint}
                    items={breakdowns[key] ?? []}
                  />
                </div>
              ))}
            </div>
          ) : (
            <Card className="mt-6 p-6">
              <p className="text-sm text-slate-600">
                Todos os quadros estão ocultos.{" "}
                <Link
                  href="/admin/equipamentos?personalizar=1"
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
