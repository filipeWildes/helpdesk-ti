import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { branchIn, branchScope } from "@/lib/branch-scope";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Feed leve para os avisos na tela. O painel consulta a cada poucos segundos:
 * administradores veem qualquer chamado novo; técnicos veem apenas os atribuídos a eles.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.role === "solicitante") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const admin = user.role === "admin";
  // Técnico: apenas os chamados das filiais pelas quais responde.
  const technician = branchScope(user);
  const technicianFilter = technician ? branchIn("t.branch_id", technician) : null;
  const scope = admin ? "1 = 1" : technicianFilter ? technicianFilter.sql : "t.assignee_id = ?";
  const scopeParams = admin ? [] : technicianFilter ? technicianFilter.params : [user.id];
  const after = Math.max(0, Number(request.nextUrl.searchParams.get("after") ?? 0) || 0);

  const max = db
    .prepare(`SELECT COALESCE(MAX(t.id), 0) AS lastId FROM tickets t WHERE ${scope}`)
    .get(...scopeParams) as { lastId: number };

  if (!after) {
    return NextResponse.json(
      { lastId: max.lastId, items: [] },
      { headers: { "cache-control": "no-store" } },
    );
  }

  const rows = db
    .prepare(
      `SELECT t.id, t.subject, t.priority, t.created_at,
              r.name AS requester_name, c.name AS category_name, tm.name AS team_name,
              COALESCE(o.name, t.channel) AS channel_name
         FROM tickets t
         JOIN users r ON r.id = t.requester_id
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN teams tm ON tm.id = t.team_id
         LEFT JOIN form_options o ON o.kind = 'canal' AND o.slug = t.channel
        WHERE t.id > ? AND ${scope}
        ORDER BY t.id ASC
        LIMIT 20`,
    )
    .all(after, ...scopeParams) as Array<{
    id: number;
    subject: string;
    priority: string;
    created_at: string;
    requester_name: string;
    category_name: string | null;
    team_name: string | null;
    channel_name: string | null;
  }>;

  const lastId = rows.length ? rows[rows.length - 1].id : after;
  return NextResponse.json(
    { lastId, items: rows },
    { headers: { "cache-control": "no-store" } },
  );
}
