import Link from "next/link";
import { requireUser } from "@/lib/auth";
import {
  countUnreadTickets,
  getDashboard,
  getDashboardLayout,
  listTickets,
  type Breakdown,
} from "@/lib/queries";
import { dashboardSummaryWidget, dashboardWidget } from "@/lib/dashboard";
import {
  BreakdownCard,
  slaColors,
} from "@/components/dashboard-widgets";
import { DashboardGrid, type DashboardGridItem } from "@/components/dashboard-grid";
import { PanelModeSwitch } from "@/components/panel-mode-switch";
import { ModalForm } from "@/components/modal-form";
import { TicketCreateForm } from "@/components/ticket-create-form";
import { Icon } from "@/components/icons";
import {
  Card,
  PageHeader,
  StatCard,
  buttonSecondary,
  buttonSuccess,
} from "@/components/ui";
import { formatDateTime, ticketCode, type DashboardMode } from "@/lib/types";

export default async function TicketDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const isStaff = user.role !== "solicitante";
  const mode: DashboardMode = user.dashboard_mode ?? "ambos";
  const showSummary = mode !== "dashboard";
  const showDashboard = mode !== "resumo";
  const customizing = params.personalizar === "1" && (showSummary || showDashboard);

  const data = getDashboard(user);
  const layout = getDashboardLayout(user, "chamados");
  const summaryLayout = getDashboardLayout(user, "chamados", "summary");
  const unread = countUnreadTickets(user);
  const recentUnread = listTickets({
    unreadFor: user.id,
    requesterId: isStaff ? undefined : user.id,
    order: "desc",
    limit: 5,
  });
  const totalOpen = data.open + data.inProgress + data.waiting;

  const breakdowns: Record<string, Breakdown[]> = {
    status: data.byStatus,
    priority: data.byPriority,
    sla: data.bySla,
    equipment: data.byEquipment,
    user: data.byUser,
    sector: data.bySector,
    category: data.byCategory,
    team: data.byTeam,
    channel: data.byChannel,
  };

  // O painel de chamados usa apenas os quadros de chamados; inventário e insumos
  // continuam no painel inicial.
  const visible = layout
    .filter((item) => item.visible && Boolean(breakdowns[item.key]))
    .map((item) => ({ ...item, widget: dashboardWidget(item.key)! }))
    .filter((item) => item.widget);

  const gridItems: DashboardGridItem[] = layout.flatMap((item) => {
    const widget = dashboardWidget(item.key);
    if (!widget || !breakdowns[item.key]) return [];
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
            items={breakdowns[item.key]}
            tone={item.key === "sla" ? slaColors : undefined}
          />
        ),
      },
    ];
  });

  function summaryContent(key: string) {
    switch (key) {
      case "summaryUnread":
        return (
          <Card className="flex h-full flex-col justify-between border-indigo-500 bg-gradient-to-br from-indigo-600 to-violet-700 p-5 text-white shadow-lg shadow-indigo-950/25">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Não visualizados</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{unread}</p>
                <p className="mt-1 text-xs text-indigo-100">
                  {unread === 0
                    ? "Tudo em dia: nenhum chamado novo aguardando leitura."
                    : "Chamados novos aguardando sua leitura."}
                </p>
              </div>
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/15 text-white">
                {unread > 0 ? (
                  <span className="absolute right-2 top-2 h-2 w-2 animate-pulse rounded-full bg-amber-300" />
                ) : null}
                <Icon name="chamados" />
              </span>
            </div>
            <Link
              href="/chamados?leitura=nao_vistos&status=todos"
              className="mt-3 inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-indigo-700 shadow-sm hover:bg-indigo-50"
            >
              Ver não visualizados
              <span aria-hidden="true">→</span>
            </Link>
          </Card>
        );
      case "summaryOpen":
        return (
          <StatCard
            label="Chamados em aberto"
            value={totalOpen}
            hint={`${data.open} aguardando triagem · ${data.inProgress} em andamento · ${data.waiting} aguardando solicitante`}
            icon="chamados"
            tone="sky"
            href="/chamados?status=abertos"
          />
        );
      case "summaryUnassigned":
        return (
          <StatCard
            label="Sem responsável"
            value={data.unassigned}
            hint="Precisam de atribuição"
            icon="usuarios"
            tone="amber"
            href="/chamados?status=abertos&responsavel=sem"
          />
        );
      case "summaryBreached":
        return (
          <StatCard
            label="SLA violado"
            value={data.breached}
            hint={`${data.atRisk} em risco nas próximas horas`}
            icon="alerta"
            tone={data.breached > 0 ? "rose" : "emerald"}
            href="/chamados?status=todos&sla=violado"
          />
        );
      case "summaryResolved":
        return (
          <StatCard
            label="Resolvidos em 7 dias"
            value={data.resolvedLast7}
            hint="Chamados concluídos recentemente"
            icon="check"
            tone="emerald"
            href="/chamados?status=encerrados"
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
        title="Painel de chamados"
        subtitle="Resumo, indicadores e chamados novos em um só lugar."
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isStaff ? (
              <Link href="/relatorios/chamados" className={buttonSuccess}>
                <Icon name="relatorio" className="h-4 w-4" />
                Gerar relatórios
              </Link>
            ) : null}
            {showSummary || showDashboard ? (
              <Link
                href={customizing ? "/chamados/painel" : "/chamados/painel?personalizar=1"}
                className={buttonSecondary}
              >
                <Icon name="editar" className="h-4 w-4" />
                {customizing ? "Concluir" : "Personalizar painel"}
              </Link>
            ) : null}
            {!isStaff ? (
              <ModalForm
                label="Novo chamado"
                title="Novo chamado"
                description="Escreva o relato do problema: o sistema gera o título e enquadra o chamado automaticamente."
              >
                <TicketCreateForm user={user} />
              </ModalForm>
            ) : null}
          </div>
        }
      />

      <div className="mb-5">
        <PanelModeSwitch mode={mode} />
      </div>

      {showSummary ? (
        <div className="space-y-4">
          {customizing ? (
            <DashboardGrid
              items={summaryGridItems}
              scope="chamados"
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
                  href="/chamados/painel?personalizar=1"
                  className="font-medium text-indigo-600 hover:text-indigo-500"
                >
                  Personalize o painel
                </Link>{" "}
                para mostrar os indicadores.
              </p>
            </Card>
          )}

          <Card className="overflow-hidden border-indigo-300">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-100 px-5 py-3">
              <div>
                <h2 className="flex items-center gap-2 font-bold text-indigo-950">
                  <Icon name="alerta" className="h-4 w-4" />
                  Chamados novos
                </h2>
                <p className="text-xs text-indigo-800">
                  Os alertas automáticos continuam aparecendo na tela quando um chamado é aberto.
                </p>
              </div>
              <Link
                href="/chamados?leitura=nao_vistos&status=todos"
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-600"
              >
                Ver todos
              </Link>
            </div>
            {recentUnread.length ? (
              <ul className="divide-y divide-slate-100">
                {recentUnread.map((ticket) => (
                  <li key={ticket.id}>
                    <Link
                      href={`/chamados/${ticket.id}`}
                      className="flex flex-wrap items-center gap-3 px-5 py-3 transition hover:bg-indigo-50/60"
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
                      <span className="font-mono text-xs text-slate-400">
                        {ticketCode(ticket.id)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">
                        {ticket.subject}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatDateTime(ticket.created_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-slate-500">
                Nenhum chamado aguardando leitura.
              </p>
            )}
          </Card>
        </div>
      ) : null}

      {showDashboard ? (
        <div className={showSummary ? "mt-6" : ""}>
          {customizing ? (
            <DashboardGrid items={gridItems} scope="chamados" />
          ) : visible.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map(({ key, widget }) => (
                <div key={key} className="h-full">
                  <BreakdownCard
                    title={widget.title}
                    hint={widget.hint}
                    items={breakdowns[key] ?? []}
                    tone={key === "sla" ? slaColors : undefined}
                  />
                </div>
              ))}
            </div>
          ) : (
            <Card className="p-6">
              <p className="text-sm text-slate-600">
                Nenhum quadro visível.{" "}
                <Link href="/chamados/painel?personalizar=1" className="font-medium text-indigo-600 hover:text-indigo-500">
                  Personalize o painel
                </Link>{" "}
                para escolher os indicadores.
              </p>
            </Card>
          )}
        </div>
      ) : null}
    </>
  );
}
