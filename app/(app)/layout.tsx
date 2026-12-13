import { isPrimaryAdmin, requireUser, SESSION_IDLE_MINUTES } from "@/lib/auth";
import {
  countUnreadTickets,
  getLastVisibleTicketId,
  getTableColumnLayouts,
  getTableColumnPrefs,
} from "@/lib/queries";
import { queueMicrosoftAutoSync } from "@/lib/microsoft-intake";
import { Sidebar } from "@/components/sidebar";
import { TicketAlerts } from "@/components/ticket-alerts";
import { LiveRefresh } from "@/components/live-refresh";
import { TableSort } from "@/components/table-sort";
import { TableColumnResize } from "@/components/table-column-resize";
import { ClickableRows } from "@/components/clickable-rows";
import { RowNumbers } from "@/components/row-numbers";
import { FlashToasts } from "@/components/flash-toasts";
import { SessionIdleLogout } from "@/components/session-idle-logout";
import { BrowserNotifications } from "@/components/browser-notifications";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const initialAlertId = getLastVisibleTicketId(user);
  const unreadCount = countUnreadTickets(user);
  const columnWidths = getTableColumnPrefs(user.id);
  const columnLayouts = getTableColumnLayouts(user.id);
  // Análise automática das entradas de e-mail e Teams: roda depois da resposta,
  // no máximo a cada 10 minutos e só para as contas com a leitura ligada.
  queueMicrosoftAutoSync();

  return (
    <div data-flash-toasts="on" className="min-h-screen md:flex">
      {/* Atalho de teclado: primeira parada do Tab, pula o menu e vai ao conteúdo. */}
      <a href="#conteudo" className="skip-link">
        Ir para o conteúdo
      </a>
      <ClickableRows />
      <Sidebar
        user={{ name: user.name, email: user.email, role: user.role, photo_path: user.photo_path }}
        unreadCount={unreadCount}
      />
      <LiveRefresh />
      <SessionIdleLogout primary={isPrimaryAdmin(user)} minutes={SESSION_IDLE_MINUTES} />
      <FlashToasts />
      <TicketAlerts role={user.role} initialLastId={initialAlertId} />
      <BrowserNotifications role={user.role} initialLastId={initialAlertId} />
      <main id="conteudo" className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">
        <TableSort />
        <TableColumnResize initial={columnWidths} layouts={columnLayouts} />
        <RowNumbers />
        <div className="mx-auto w-full max-w-6xl">
          {children}
        </div>
      </main>
    </div>
  );
}
