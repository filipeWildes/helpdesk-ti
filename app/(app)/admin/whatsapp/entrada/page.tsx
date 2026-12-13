import { syncMicrosoftIntakeAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  whatsappConversationPreview,
  whatsappMessageCount,
  whatsappSenderLabels,
} from "@/lib/whatsapp";
import { Card, ListHeader, PageHeader, buttonPrimary, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { IntakeEntriesTable, type IntakeEntryRow } from "@/components/intake-table";
import { PendingSubmit } from "@/components/email/pending-submit";

interface IntakeTotalsRow {
  tickets: number | null;
  pending: number | null;
}

/**
 * Caixa de entrada do módulo WhatsApp: a IA lê as mensagens recebidas pelo
 * número conectado à Cloud API da Meta e registra cada uma. O chamado só é
 * aberto quando o administrador/técnico clica em “Gerar chamado” na entrada, que
 * manda a IA analisar a mensagem e abre o modal do chamado.
 */
export default async function WhatsappInboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : "";
  const erro = typeof params.erro === "string" ? params.erro : "";
  const motivo = typeof params.motivo === "string" ? params.motivo : "";
  const created = /^\d+$/.test(ok) ? ok : null;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const rawSituacao = typeof params.situacao === "string" ? params.situacao : "";
  const situacao =
    rawSituacao === "chamado" || rawSituacao === "aguardando" ? rawSituacao : "";

  const canGenerate = user.role !== "solicitante";

  const totals = getDb()
    .prepare(
      `SELECT SUM(CASE WHEN ticket_id IS NOT NULL THEN 1 ELSE 0 END) AS tickets,
              SUM(CASE WHEN ticket_id IS NULL THEN 1 ELSE 0 END) AS pending
         FROM microsoft_intake_items
        WHERE user_id = ? AND source = 'whatsapp' AND dismissed_at = ''`,
    )
    .get(user.id) as unknown as IntakeTotalsRow;

  const rows = getDb()
    .prepare(
      `SELECT i.id, i.source, i.sender_email, i.subject, i.created_at, i.received_at,
              i.analysis, i.skipped_reason,
              t.id AS ticket_id, t.subject AS ticket_subject,
              t.description AS ticket_description, t.status AS ticket_status
         FROM microsoft_intake_items i
         LEFT JOIN tickets t ON t.id = i.ticket_id
        WHERE i.user_id = ? AND i.source = 'whatsapp' AND i.dismissed_at = ''
          AND (? = '' OR (? = 'chamado' AND i.ticket_id IS NOT NULL) OR (? = 'aguardando' AND i.ticket_id IS NULL))
        ORDER BY i.created_at DESC, i.id DESC
        LIMIT 200`,
    )
    .all(user.id, situacao, situacao, situacao) as unknown as IntakeEntryRow[];

  // Remetente: o nome vem do cadastro do equipamento (celular + usuário) e, sem
  // cadastro, fica o próprio número. A mensagem mostra a prévia da conversa do dia.
  const labels = whatsappSenderLabels(rows.map((row) => row.sender_email));
  const previewCache = new Map<string, string>();
  const allItems = rows.map((row) => {
    const when = row.received_at ?? row.created_at;
    const cacheKey = `${row.sender_email}|${when.slice(0, 10)}`;
    let preview = previewCache.get(cacheKey);
    if (preview === undefined) {
      preview = whatsappConversationPreview(row.sender_email, when);
      previewCache.set(cacheKey, preview);
    }
    return {
      ...row,
      sender_label: labels.get(row.sender_email) ?? row.sender_email,
      preview: preview || row.subject,
    };
  });

  const needle = q.toLowerCase();
  const items = needle
    ? allItems.filter((item) =>
        [item.sender_label, item.sender_email, item.subject, item.preview]
          .join(" ")
          .toLowerCase()
          .includes(needle),
      )
    : allItems;

  const number = (value: number | null) => Number(value ?? 0);
  const received = whatsappMessageCount();

  return (
    <div className="list-shell flex min-h-0 flex-col gap-4">
      <PageHeader
        title="Caixa de entrada do WhatsApp"
        subtitle="A IA lê as mensagens recebidas pelo WhatsApp e prepara os chamados para você conferir."
      />

      {ok === "dispensado" ? (
        <div className="alert-inline alert-inline-success">
          Conversa dispensada. Ela saiu da lista e está na Lixeira do WhatsApp, no menu do módulo,
          de onde pode voltar. Também volta quando o contato mandar uma mensagem nova.
        </div>
      ) : null}

      {erro === "entrada" ? (
        <div className="alert-inline alert-inline-error">
          {motivo === "registro"
            ? "Esta entrada não existe mais. Atualize a página e clique em “Gerar chamado” de novo."
            : "Não foi possível analisar a mensagem agora. Confira a configuração da I.A. e tente de novo."}
        </div>
      ) : null}

      {created !== null ? (
        <div className="alert-inline alert-inline-success">
          Verificação concluída: {created}{" "}
          {created === "1" ? "nova mensagem lida" : "novas mensagens lidas"}. Abra a entrada e use
          “Gerar chamado” para a IA analisar a mensagem e abrir o modal do chamado.
        </div>
      ) : null}

      <dl className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-1 px-1 text-xs text-slate-500">
        <div className="flex items-baseline gap-1.5">
          <dt>Chamados abertos</dt>
          <dd className="text-sm font-semibold tabular-nums text-slate-900">
            {number(totals.tickets)}
          </dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt>Aguardando chamado</dt>
          <dd className="text-sm font-semibold tabular-nums text-slate-900">
            {number(totals.pending)}
          </dd>
        </div>
        <div className="flex items-baseline gap-1.5">
          <dt>Mensagens recebidas</dt>
          <dd className="text-sm font-semibold tabular-nums text-slate-900">{received}</dd>
        </div>
        <p className="ml-auto hidden lg:block">
          Prompt da análise e webhook em Administração → Configurações → WhatsApp.
        </p>
      </dl>

      <ListToolbar
        q={q}
        placeholder="Buscar por nome ou número do contato…"
        activeCount={situacao ? 1 : 0}
        clearHref="/admin/whatsapp/entrada"
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "remetente", label: "Remetente" },
              { key: "mensagem", label: "Mensagem" },
              { key: "chamado", label: "Chamado" },
              { key: "quando", label: "Quando" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Situação" htmlFor="situacao">
          <select id="situacao" name="situacao" defaultValue={situacao} className={inputClass}>
            <option value="">Todas</option>
            <option value="chamado">Com chamado aberto</option>
            <option value="aguardando">Aguardando chamado</option>
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Últimas entradas analisadas"
          hint="Cada linha mostra a conversa do dia e o chamado aberto (quando houve). O clique na mensagem abre o histórico do dia; “Gerar chamado” manda a IA ler esse histórico e abre o modal do chamado."
          count={`${items.length} ${items.length === 1 ? "entrada" : "entradas"}`}
          right={
            <div className="flex flex-wrap items-center gap-2">
              <form action={syncMicrosoftIntakeAction}>
                <input type="hidden" name="origem" value="whatsapp" />
                <PendingSubmit
                  className={`${buttonPrimary} whitespace-nowrap`}
                  icon="olho"
                  pending={{
                    title: "Verificando as mensagens do WhatsApp…",
                    description:
                      "As mensagens novas recebidas pela Meta estão sendo registradas na lista.",
                  }}
                >
                  Verificar
                </PendingSubmit>
              </form>
            </div>
          }
        />

        <IntakeEntriesTable
          items={items}
          canGenerate={canGenerate}
          canDismiss={canGenerate}
          showSource={false}
          showSender
          emptyTitle={q || situacao ? "Nenhuma mensagem para esta busca" : "Nenhuma mensagem analisada ainda"}
          emptyDescription={
            q || situacao
              ? "Ajuste a busca ou os filtros para ver as outras entradas."
              : "Configure o webhook e o token em Administração → Configurações → WhatsApp e use “Verificar” para ler as mensagens recebidas."
          }
        />
      </Card>
    </div>
  );
}
