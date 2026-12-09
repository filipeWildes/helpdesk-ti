import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  countDeletedTickets,
  countInProgressTickets,
  countTicketsWithStatus,
  countUnreadTickets,
} from "@/lib/queries";
import { countTicketDrafts } from "@/lib/ticket-drafts";

export const dynamic = "force-dynamic";

/** Contadores do menu lateral, consultados pelo navegador sem recarregar a página. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  return NextResponse.json(
    {
      unread: countUnreadTickets(user),
      progress: countInProgressTickets(user),
      resolved: countTicketsWithStatus(user, "resolvido"),
      cancelled: countTicketsWithStatus(user, "cancelado"),
      drafts: countTicketDrafts(user.id),
      deleted: countDeletedTickets(user),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
