import { requireUser } from "@/lib/auth";
import { countUnreadTickets, getLastVisibleTicketId } from "@/lib/queries";
import { Sidebar } from "@/components/sidebar";
import { TicketAlerts } from "@/components/ticket-alerts";
import { TableSort } from "@/components/table-sort";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const initialAlertId = getLastVisibleTicketId(user);
  const unreadCount = countUnreadTickets(user);

  return (
    <div className="min-h-screen md:flex">
      <Sidebar
        user={{ name: user.name, email: user.email, role: user.role, photo_path: user.photo_path }}
        unreadCount={unreadCount}
      />
      <TicketAlerts role={user.role} initialLastId={initialAlertId} />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">
        <TableSort />
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
