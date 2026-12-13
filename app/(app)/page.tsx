import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import {
  countUnreadTickets,
  getDashboard,
  getDashboardLayout,
  getInventoryDashboard,
  listUnreadReplyAlerts,
  type Breakdown,
  type InventoryDashboard,
} from "@/lib/queries";
import { dashboardSummaryWidget, dashboardWidget } from "@/lib/dashboard";
import { equipmentBreakdownHref, ticketBreakdownHref } from "@/lib/dashboard-links";
import { DashboardGrid, type DashboardGridItem } from "@/components/dashboard-grid";
import { NoticeBoard, type NoticeAlert } from "@/components/notice-board";
import { NoticeToastBridge } from "@/components/notice-toasts";
import { stockTextClass } from "@/lib/stock-tone";
import { ticketCode } from "@/lib/types";
import {
  Card,
  PageHeader,
  StatCard,
  buttonPrimary,
  buttonSecondary,
  buttonSuccess,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { ModalForm } from "@/components/modal-form";
import { TicketCreateForm } from "@/components/ticket-create-form";
import { TICKET_PENDING } from "@/components/ticket-pending";
import { systemAlerts } from "@/lib/system-alerts";
import { sendAlertsDigestAction } from "@/lib/controllers/dashboard";

/** Primeira linha da mensagem, curta o bastante para caber em um aviso. */
function excerpt(body: string): string {
  const clean = body.replace(/\s+/g, " ").trim();
  return clean.length > 140 ? `${clean.slice(0, 140)}…` : clean;
}

const slaColors: Record<string, string> = {
  Violado: "bg-rose-500",
  "Em risco": "bg-amber-500",
  Cumprido: "bg-emerald-500",
  "No prazo": "bg-sky-500",
};

function BreakdownCard({
  title,
  hint,
  items,
  tone,
  hrefFor,
}: {
  title: string;
  hint: string;
  items: Breakdown[];
  tone?: Record<string, string>;
  /** Cada linha do quadro pode abrir a lista já filtrada. */
  hrefFor?: (label: string) => string | undefined;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  const total = items.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card className="dashboard-card flex h-full flex-col overflow-hidden p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-bold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">{hint}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          {total}
        </span>
      </div>

      {items.length ? (
        <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-4 [scrollbar-gutter:stable]">
          {items.slice(0, 8).map((item) => {
            const href = hrefFor?.(item.label);
            const row = (
              <>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-slate-700 group-hover:text-indigo-600">
                    {item.label}
                  </span>
                  <span className="shrink-0 text-slate-500">{item.value}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${tone?.[item.label] ?? "bg-indigo-500"}`}
                    style={{ width: `${Math.max(6, (item.value / max) * 100)}%` }}
                  />
                </div>
              </>
            );
            return href ? (
              <Link
                key={item.label}
                href={href}
                className="group block rounded-md outline-none transition focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                {row}
              </Link>
            ) : (
              <div key={item.label}>{row}</div>
            );
          })}
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">Nenhum chamado registrado ainda.</p>
      )}
    </Card>
  );
}

function SupplyCard({ inventory }: { inventory: InventoryDashboard }) {
  return (
    <Card className="dashboard-card flex h-full flex-col overflow-y-auto p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-bold text-slate-900">Insumos de impressão</h2>
          <p className="text-xs text-slate-500">Estoque, consumo e itens para repor</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
            inventory.lowStock.length ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {inventory.lowStock.length} em reposição
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">Itens cadastrados</dt>
          <dd className="mt-1 text-xl font-semibold text-slate-900">{inventory.suppliesTotal}</dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">Saldo total</dt>
          <dd className="mt-1 text-xl font-semibold text-slate-900">{inventory.stockTotal}</dd>
        </div>
      </dl>

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Reposição necessária
        </p>
        {inventory.lowStock.length ? (
          <ul className="mt-2 space-y-2">
            {inventory.lowStock.slice(0, 5).map((supply) => (
              <li key={supply.id} className="flex items-center justify-between gap-3 text-sm">
                <Link
                  href={`/admin/impressao/lista?q=${encodeURIComponent(supply.name)}`}
                  className="truncate text-slate-700 hover:text-indigo-600 hover:underline"
                >
                  {supply.name}
                </Link>
                <span
                  className={`shrink-0 font-medium ${stockTextClass(supply.stock, supply.min_stock)}`}
                >
                  {supply.stock}/{supply.min_stock}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Todos os insumos estão acima do mínimo.</p>
        )}
        {inventory.lowStock.length ? (
          <Link
            href="/admin/impressao/lista?estoque=baixo"
            className="mt-2 inline-flex text-xs font-semibold text-indigo-700 hover:text-indigo-600"
          >
            Ver itens abaixo do mínimo →
          </Link>
        ) : null}
      </div>

      <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
        Consumo nos últimos 30 dias: <strong className="text-slate-700">{inventory.consumed30}</strong>
      </p>
    </Card>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const isAdmin = user.role === "admin";
  // Equipamentos e insumos também estão liberados para a equipe técnica.
  const canEquipment = isAdmin || user.role === "agente";
  const isStaff = user.role !== "solicitante";
  // O painel mostra sempre o resumo e os quadros; a antiga barra de exibição saiu.
  const showSummary = true;
  const showDashboard = true;
  const customizing = params.personalizar === "1";
  const data = getDashboard(user);
  const layout = getDashboardLayout(user);
  const summaryLayout = getDashboardLayout(user, "principal", "summary");
  // Técnico: inventário e estoque apenas das filiais pelas quais responde.
  const inventoryScope = isStaff ? branchScope(user) : null;
  const inventory = isStaff
    ? getInventoryDashboard(inventoryScope ? { branchIds: inventoryScope } : undefined)
    : null;
  const totalOpen = data.open + data.inProgress + data.waiting;
  const firstName = user.name.split(" ")[0];
  const unread = isStaff ? countUnreadTickets(user) : 0;

  // A chave de cada aviso recorrente carrega a situação atual: quem dispensou
  // “3 chamados não lidos” volta a ser avisado quando o número muda (chegou um
  // chamado novo, outra máquina entrou em manutenção etc.).
  const alerts: NoticeAlert[] = [];
  // Avisos de integração e de SLA vêm primeiro: são falhas que pedem ação.
  const operationAlerts: NoticeAlert[] = isAdmin
    ? systemAlerts().map((alert) => ({
        key: alert.key,
        tone: alert.tone,
        icon: alert.tone === "danger" ? ("alerta" as const) : ("admin" as const),
        title: alert.title,
        description: alert.description,
        href: alert.href,
        actionLabel: alert.actionLabel,
      }))
    : [];
  if (unread > 0) {
    alerts.push({
      key: `unread-tickets:${unread}`,
      tone: "info",
      icon: "chamados",
      title: `${unread} ${unread === 1 ? "chamado não lido" : "chamados não lidos"}`,
      description: "Há chamados aguardando a primeira leitura da equipe.",
      href: "/chamados?leitura=nao_vistos&status=todos",
      actionLabel: "Ver não lidos",
    });
  }
  if (inventory && (inventory.equipmentMaintenance > 0 || inventory.equipmentDefective > 0)) {
    const attention = inventory.equipmentMaintenance + inventory.equipmentDefective;
    alerts.push({
      key: `equipment-attention:${attention}`,
      tone: "danger",
      icon: inventory.equipmentDefective > 0 ? "alerta" : "equipamentos",
      title: `${attention} ${
        attention === 1
          ? "equipamento em manutenção ou com defeito"
          : "equipamentos em manutenção ou com defeito"
      }`,
      description: `${inventory.equipmentMaintenance} em manutenção · ${inventory.equipmentDefective} com defeito`,
      href: canEquipment ? "/admin/equipamentos" : undefined,
      actionLabel: "Ver equipamentos",
    });
  }
  if (inventory?.lowStock.length) {
    const names = inventory.lowStock.slice(0, 3).map((supply) => supply.name).join(" · ");
    alerts.push({
      key: `low-stock:${inventory.lowStock.length}`,
      tone: "warning",
      icon: "impressao",
      // O quadro conta quem está no mínimo ou abaixo dele: a quantidade igual ao mínimo
      // também precisa de reposição, mas não está abaixo dele.
      title: `${inventory.lowStock.length} ${
        inventory.lowStock.length === 1
          ? "insumo no estoque mínimo ou abaixo"
          : "insumos no estoque mínimo ou abaixo"
      }`,
      description: `Reposição pendente: ${names}${inventory.lowStock.length > 3 ? " · …" : ""}`,
      href: canEquipment ? "/admin/impressao/lista?estoque=baixo" : undefined,
      actionLabel: "Ver insumos",
    });
  }

  // Novas mensagens nos chamados entram no mesmo quadro, com o tom roxo.
  const replyAlerts: NoticeAlert[] = listUnreadReplyAlerts(user).map((reply) => ({
    key: `ticket-reply-${reply.message_id}`,
    tone: "purple",
    icon: "chamados",
    title: `Nova mensagem no chamado ${ticketCode(reply.ticket_id)}`,
    description: `${reply.author_name}: ${excerpt(reply.body)}`,
    href: `/chamados/${reply.ticket_id}`,
    actionLabel: user.role === "solicitante" ? "Visualizar chamado" : "Abrir chamado",
  }));
  const allAlerts = [...operationAlerts, ...alerts, ...replyAlerts];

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

  const visible = layout
    .filter((item) => item.visible)
    .map((item) => ({ ...item, widget: dashboardWidget(item.key) }))
    .filter((item) => item.widget);

  function widgetContent(key: string, title: string, hint: string) {
    if (key === "equipmentCategory" && inventory) {
      return (
        <BreakdownCard
          title={title}
          hint={hint}
          items={inventory.equipmentByCategory}
          tone={{ Manutenção: "bg-amber-500" }}
          hrefFor={(label) => equipmentBreakdownHref("equipmentCategory", label)}
        />
      );
    }
    if (key === "supplyStock" && inventory) {
      return <SupplyCard inventory={inventory} />;
    }
    return (
      <BreakdownCard
        title={title}
        hint={hint}
        items={breakdowns[key] ?? []}
        tone={key === "sla" ? slaColors : undefined}
        hrefFor={(label) => ticketBreakdownHref(key, label)}
      />
    );
  }

  const gridItems: DashboardGridItem[] = layout.flatMap((item) => {
    const widget = dashboardWidget(item.key);
    if (!widget) return [];
    if ((item.key === "equipmentCategory" || item.key === "supplyStock") && !inventory) return [];
    return [
      {
        key: item.key,
        visible: item.visible,
        title: widget.title,
        hint: widget.hint,
        content: widgetContent(item.key, widget.title, widget.hint),
      },
    ];
  });

  function summaryContent(key: string) {
    switch (key) {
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
      case "summaryCompliance":
        return (
          <StatCard
            label="Cumprimento de SLA"
            value={`${data.compliance}%`}
            hint={`${data.resolvedLast7} resolvidos nos últimos 7 dias`}
            icon="check"
            tone="emerald"
            href="/chamados?status=encerrados&sla=cumprido"
          />
        );
      case "summaryEquipmentTotal":
        if (!inventory) return null;
        return (
          <StatCard
            label="Equipamentos"
            value={inventory.equipmentTotal}
            hint={`${inventory.equipmentInUse} em uso · ${inventory.equipmentByCategory.map((item) => `${item.label}: ${item.value}`).join(" · ")}`}
            icon="equipamentos"
            tone="indigo"
            href="/admin/equipamentos"
          />
        );
      case "summaryEquipmentAttention":
        if (!inventory) return null;
        return (
          <StatCard
            label="Manutenção / defeito"
            value={inventory.equipmentMaintenance + inventory.equipmentDefective}
            href="/admin/equipamentos"
            hint={`${inventory.equipmentMaintenance} em manutenção · ${inventory.equipmentDefective} com defeito`}
            icon="alerta"
            tone={
              inventory.equipmentDefective > 0
                ? "rose"
                : inventory.equipmentMaintenance > 0
                  ? "amber"
                  : "emerald"
            }
          />
        );
      case "summarySupplies":
        if (!inventory) return null;
        return (
          <StatCard
            label="Insumos cadastrados"
            value={inventory.suppliesTotal}
            hint={`${inventory.stockTotal} itens em saldo · ${inventory.consumed30} consumidos em 30 dias`}
            icon="impressao"
            tone="sky"
            href="/admin/impressao/lista"
          />
        );
      case "summarySuppliesLow":
        if (!inventory) return null;
        return (
          <StatCard
            label="Reposição pendente"
            value={inventory.lowStock.length}
            hint="Insumos no estoque mínimo ou abaixo"
            icon="filas"
            tone={inventory.lowStock.length > 0 ? "rose" : "emerald"}
            href="/admin/impressao/lista?estoque=baixo"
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
        title={`Olá, ${firstName}`}
        subtitle={
          isStaff
            ? "Chamados, equipamentos e insumos de impressão em um só painel."
            : "Resumo dos seus chamados e dos equipamentos envolvidos."
        }
        action={
          <div className="flex flex-wrap gap-2">
            {isAdmin && operationAlerts.length ? (
              <form action={sendAlertsDigestAction}>
                <button type="submit" className={buttonSecondary}>
                  <Icon name="email" className="h-4 w-4" />
                  Enviar avisos por e-mail
                </button>
              </form>
            ) : null}
            {isAdmin ? (
              <Link href="/relatorios" className={buttonSuccess}>
                <Icon name="relatorio" className="h-4 w-4" />
                Gerar relatórios
              </Link>
            ) : null}
            {showSummary || showDashboard ? (
              <Link
                href={customizing ? "/" : "/?personalizar=1"}
                className={buttonSecondary}
              >
                <Icon name="editar" className="h-4 w-4" />
                {customizing ? "Concluir" : "Personalizar painel"}
              </Link>
            ) : null}
            {/* Abrir chamado fica no painel de chamados; aqui só para o solicitante. */}
            {!isStaff ? (
              <ModalForm
                label="Novo"
                title="Novo chamado"
                description="Descreva o problema com o máximo de detalhes para agilizar o atendimento."
                pendingMessage={TICKET_PENDING}
              >
                <TicketCreateForm user={user} />
              </ModalForm>
            ) : null}
          </div>
        }
      />

      {params.ok === "resumo" ? (
        <div className="alert-inline alert-inline-success">
          Resumo dos avisos enviado para os administradores com e-mail no cadastro.
        </div>
      ) : null}
      {params.ok === "resumo-vazio" ? (
        <div className="alert-inline alert-inline-info">
          Nenhum aviso aberto agora, então nada foi enviado.
        </div>
      ) : null}
      {params.erro === "resumo-envio" ? (
        <div className="alert-inline alert-inline-error">
          O Microsoft 365 recusou o resumo. Confira as credenciais em Configurações de e-mail.
        </div>
      ) : null}
      {params.erro === "resumo-remetente" ? (
        <div className="alert-inline alert-inline-error">
          Esta conta não tem e-mail no cadastro e não pode enviar o resumo.
        </div>
      ) : null}
      {params.erro === "resumo-destinatario" ? (
        <div className="alert-inline alert-inline-error">
          Nenhum administrador tem e-mail no cadastro para receber o resumo.
        </div>
      ) : null}

      {/* O quadro de avisos fica no topo do painel; itens novos também viram quadros flutuantes. */}
      {/* O quadro fica sempre visível: sem avisos, mostra o contorno verde. */}
      <NoticeBoard alerts={allAlerts} className="mb-5" />
      <NoticeToastBridge
        alerts={allAlerts.map((alert) => ({
          key: alert.key,
          title: String(alert.title),
          description: alert.description ? String(alert.description) : undefined,
          tone: alert.tone,
        }      ))}
      />


      {!isStaff ? (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          {[
            { label: "Todos", hint: "Seus chamados", value: data.total, href: "/chamados?status=todos", icon: "chamados" as const },
            { label: "Encerrados", hint: "Resolvidos, fechados e cancelados", value: data.finished, href: "/chamados?status=encerrados", icon: "check" as const },
            { label: "Ativos", hint: "Abertos, em andamento e aguardando você", value: totalOpen, href: "/chamados?status=abertos", icon: "filas" as const },
          ].map((item) => (
            <Link key={item.label} href={item.href} className="block">
              <Card className="flex h-full items-center justify-between gap-3 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/30">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.hint}</p>
                </div>
                <span className="flex items-center gap-2">
                  <span className="text-2xl font-semibold tracking-tight text-slate-900">{item.value}</span>
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Icon name={item.icon} className="h-4 w-4" />
                  </span>
                </span>
              </Card>
            </Link>
          ))}
        </div>
      ) : null}

      {showSummary ? (
        customizing ? (
          <DashboardGrid
            items={summaryGridItems}
            scope="principal"
            section="summary"
            variant="summary"
            columns={4}
          />
        ) : summaryVisible.length ? (
          // Quantos quadros ficarem visíveis, eles se dividem na largura do painel e o
          // último termina na mesma margem da lista da caixa de entrada.
          <div className="mb-5 flex flex-wrap gap-4">
            {summaryVisible.map(({ key }) => (
              <div key={key} className="h-full min-w-0 flex-1 basis-[13rem]">
                {summaryContent(key)}
              </div>
            ))}
          </div>
        ) : (
          <Card className="mb-5 p-6">
            <p className="text-sm text-slate-600">
              Todos os resumos estão ocultos.{" "}
              <Link href="/?personalizar=1" className="font-medium text-indigo-600 hover:text-indigo-500">
                Personalize o painel
              </Link>{" "}
              para mostrar os indicadores.
            </p>
          </Card>
        )
      ) : null}

      {showDashboard ? (
        customizing ? (
          <div>
            <DashboardGrid items={gridItems} showHint={!showSummary} />
          </div>
        ) : visible.length ? (
          <div className="flex flex-wrap gap-4">
            {visible.map(({ key, widget }) => (
              <div key={key} className="h-full min-w-0 flex-1 basis-[18rem]">
                {widgetContent(key, widget!.title, widget!.hint)}
              </div>
            ))}
          </div>
        ) : (
          <Card className="p-6">
            <p className="text-sm text-slate-600">
              Todos os quadros estão ocultos.{" "}
              <Link href="/?personalizar=1" className="font-medium text-indigo-600 hover:text-indigo-500">
                Personalize o painel
              </Link>{" "}
              para mostrar o que precisa acompanhar.
            </p>
          </Card>
        )
      ) : null}
    </>
  );
}
