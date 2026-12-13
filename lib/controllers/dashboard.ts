"use server";

/**
 * Ações de painéis, colunas e preferências de tabela.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireUser } from "../auth";
import { logActivity } from "../activity";
import { getDb } from "../db";
import { senderForUser } from "../email";
import { sendEmailViaGraph } from "../email-graph";
import { systemAlerts } from "../system-alerts";
import { getDashboardLayout } from "../queries";
import { availableColumns } from "../ticket-columns";
import { DASHBOARD_SCOPES, type DashboardScope, type DashboardSection } from "../dashboard";

/**
 * Envia o resumo dos avisos de operação para os administradores com e-mail no
 * cadastro. Sem aviso ou sem remetente, a tela explica e nada é enviado.
 */
export async function sendAlertsDigestAction(): Promise<void> {
  const admin = await requireAdmin();
  const alerts = systemAlerts();
  if (!alerts.length) redirect("/?ok=resumo-vazio");

  const sender = senderForUser(admin);
  if (!sender) redirect("/?erro=resumo-remetente");

  const recipients = getDb()
    .prepare("SELECT email FROM users WHERE role = 'admin' AND length(trim(email)) > 0")
    .all() as Array<{ email: string }>;
  if (!recipients.length) redirect("/?erro=resumo-destinatario");

  const rows = alerts
    .map(
      (alert) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;vertical-align:top"><strong>${alert.title}</strong><br><span style="color:#475569">${alert.description}</span></td></tr>`,
    )
    .join("");

  const result = await sendEmailViaGraph({
    subject: `Avisos do HelpDesk TI · ${alerts.length}`,
    sender,
    recipients: recipients.map((row) => ({ address: row.email, name: "", kind: "to" })),
    html: `<p>Resumo gerado em ${new Date().toLocaleString("pt-BR")}.</p><table style="border-collapse:collapse;width:100%">${rows}</table>`,
  });

  logActivity({
    kind: "sistema",
    action: "Avisos",
    summary: result.ok
      ? `Resumo de avisos enviado (${alerts.length})`
      : "Falha no envio do resumo de avisos",
    detail: result.ok
      ? `${recipients.length} administrador(es) avisado(s) por ${admin.name}.`
      : `${result.error} — tentativa de ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  redirect(result.ok ? "/?ok=resumo" : "/?erro=resumo-envio");
}

function dashboardScopeFrom(value: unknown): DashboardScope {
  return DASHBOARD_SCOPES.includes(value as DashboardScope)
    ? (value as DashboardScope)
    : "principal";
}

function dashboardSectionFrom(value: unknown): DashboardSection {
  return value === "summary" || value === "alerts" ? value : "dashboard";
}

function revalidateDashboardPanels() {
  revalidatePath("/");
  revalidatePath("/admin/equipamentos");
  revalidatePath("/admin/impressao");
}

function saveDashboardLayout(
  userId: number,
  scope: DashboardScope,
  layout: Array<{ key: string; visible: boolean }>,
) {
  const db = getDb();
  db.exec("BEGIN");
  try {
    // Só substitui as chaves desta seção; o resumo e o dashboard têm layouts independentes.
    if (layout.length) {
      const placeholders = layout.map(() => "?").join(", ");
      db.prepare(
        `DELETE FROM dashboard_widgets
          WHERE user_id = ? AND scope = ? AND widget_key IN (${placeholders})`,
      ).run(userId, scope, ...layout.map((item) => item.key));
    }
    const insert = db.prepare(
      "INSERT INTO dashboard_widgets (user_id, scope, widget_key, position, visible) VALUES (?, ?, ?, ?, ?)",
    );
    layout.forEach((item, index) =>
      insert.run(userId, scope, item.key, index + 1, item.visible ? 1 : 0),
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  revalidateDashboardPanels();
}

/** Grava a nova ordem (arrastar ou setas) do painel sem recarregar a página no topo. */

export async function reorderDashboardAction(
  scope: DashboardScope,
  keys: string[],
  section: DashboardSection = "dashboard",
): Promise<void> {
  const user = await requireUser();
  const panel = dashboardScopeFrom(scope);
  const area = dashboardSectionFrom(section);
  const layout = getDashboardLayout(user, panel, area);
  const byKey = new Map(layout.map((item) => [item.key, item]));
  const next: Array<{ key: string; visible: boolean }> = [];

  for (const key of keys) {
    const item = byKey.get(key);
    if (!item) continue;
    next.push(item);
    byKey.delete(key);
  }
  for (const item of byKey.values()) next.push(item);

  saveDashboardLayout(user.id, panel, next);
}

/* ------------------------------------------------------------------ *
 * Colunas da listagem de chamados
 * ------------------------------------------------------------------ */

export async function saveTicketColumnsAction(formData: FormData): Promise<void> {
  const user = await requireAdmin();
  const selected = new Set(formData.getAll("columns").map(String));
  const available = availableColumns("admin");
  const db = getDb();

  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM ticket_column_prefs WHERE user_id = ?").run(user.id);
    const insert = db.prepare(
      "INSERT INTO ticket_column_prefs (user_id, column_key, position, visible) VALUES (?, ?, ?, ?)",
    );
    available.forEach((column, index) =>
      insert.run(user.id, column.key, index + 1, selected.has(column.key) ? 1 : 0),
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  revalidatePath("/chamados");
}

/* ------------------------------------------------------------------ *
 * Larguras das colunas das listas
 * ------------------------------------------------------------------ */

/**
 * Salva as larguras de uma tabela para o usuário atual. A chave identifica a
 * rota e a tabela, então cada lista guarda a própria organização.
 */

export async function saveTableColumnWidthsAction(input: {
  tableKey: string;
  widths: Record<string, number>;
}): Promise<void> {
  const user = await requireUser();
  const tableKey = String(input?.tableKey ?? "").slice(0, 120);
  if (!tableKey) return;

  const widths: Record<string, number> = {};
  for (const [key, value] of Object.entries(input?.widths ?? {})) {
    const px = Math.round(Number(value));
    if (Number.isFinite(px) && px >= 48 && px <= 900) widths[key.slice(0, 60)] = px;
  }

  getDb()
    .prepare(
      `INSERT INTO table_column_prefs (user_id, table_key, widths, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, table_key) DO UPDATE
         SET widths = excluded.widths, updated_at = excluded.updated_at`,
    )
    .run(user.id, tableKey, JSON.stringify(widths), new Date().toISOString());
}

/**
 * Salva a ordem e as colunas ocultas de uma tabela para o usuário atual. A chave é a
 * mesma das larguras, então cada lista guarda a própria organização.
 */

export async function saveTableColumnLayoutAction(input: {
  tableKey: string;
  order?: string[];
  hidden?: string[];
  unlocked?: string[];
  locked?: string[];
}): Promise<void> {
  const user = await requireUser();
  const tableKey = String(input?.tableKey ?? "").slice(0, 120);
  if (!tableKey) return;

  const clean = (list: unknown) =>
    Array.from(
      new Set(
        (Array.isArray(list) ? list : [])
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.slice(0, 60).trim())
          .filter(Boolean),
      ),
    ).slice(0, 120);

  const layout = JSON.stringify({
    order: clean(input?.order),
    hidden: clean(input?.hidden),
    unlocked: clean(input?.unlocked),
    locked: clean(input?.locked),
  });
  getDb()
    .prepare(
      `INSERT INTO table_column_prefs (user_id, table_key, widths, layout, updated_at)
       VALUES (?, ?, '{}', ?, ?)
       ON CONFLICT(user_id, table_key) DO UPDATE
         SET layout = excluded.layout, updated_at = excluded.updated_at`,
    )
    .run(user.id, tableKey, layout, new Date().toISOString());
}

export async function toggleDashboardWidgetAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const scope = dashboardScopeFrom(formData.get("scope"));
  const section = dashboardSectionFrom(formData.get("section"));
  const key = String(formData.get("key") ?? "");
  const layout = getDashboardLayout(user, scope, section).map((item) =>
    item.key === key ? { ...item, visible: !item.visible } : item,
  );
  saveDashboardLayout(user.id, scope, layout);
}

/** Alterna entre resumo, dashboard e os dois, salvando a escolha por usuário. */

export async function saveDashboardModeAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const mode = String(formData.get("mode") ?? "");
  if (!["resumo", "dashboard", "ambos"].includes(mode)) return;
  getDb().prepare("UPDATE users SET dashboard_mode = ? WHERE id = ?").run(mode, user.id);
  revalidateDashboardPanels();
}

/* ------------------------------------------------------------------ *
 * Formulário de chamado personalizável
 * ------------------------------------------------------------------ */
