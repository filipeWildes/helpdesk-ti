import Link from "next/link";
import { syncMicrosoftIntakeAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { microsoftConnection } from "@/lib/microsoft";
import { Card, PageHeader, buttonPrimary, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { Icon } from "@/components/icons";
import { IntakeEntriesTable, type IntakeEntryRow } from "@/components/intake-table";
import { PendingSubmit } from "@/components/email/pending-submit";

interface IntakeTotalsRow {
  tickets: number | null;
  pending: number | null;
  read: number | null;
}

/** Prévia do chat: o texto que a IA leu, em uma linha curta, sem quebras. */
function chatPreview(analysis: string | undefined): string {
  if (!analysis) return "";
  try {
    const parsed = JSON.parse(analysis) as { text?: unknown };
    const text = typeof parsed.text === "string" ? parsed.text : "";
    const clean = text.replace(/\s+/g, " ").trim();
    return clean.length > 180 ? `${clean.slice(0, 180)}…` : clean;
  } catch {
    return "";
  }
}

/**
 * Caixa de entrada do módulo Teams: a IA lê os chats 1:1 da conta Microsoft
 * vinculada e registra cada conversa. O chamado só é aberto quando o
 * administrador/técnico clica em “Gerar chamado” na entrada, que abre o modal
 * do chamado com a análise da IA. A página segue o mesmo padrão da caixa de
 * entrada de e-mails: título, números da leitura e a lista ocupando o restante
 * da tela, com o botão Verificar no canto direito do quadro.
 * A conferência da conta fica no painel de configuração da I.A. e nas
 * configurações do Teams; aqui ficam só a lista e o botão de verificar.
 */
export default async function TeamsInboxPage({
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

  const connection = microsoftConnection(user.id);
  const canGenerate = user.role !== "solicitante";

  const totals = getDb()
    .prepare(
      `SELECT SUM(CASE WHEN ticket_id IS NOT NULL THEN 1 ELSE 0 END) AS tickets,
              SUM(CASE WHEN ticket_id IS NULL THEN 1 ELSE 0 END) AS pending,
              COUNT(*) AS read
         FROM microsoft_intake_items
        WHERE user_id = ? AND source = 'teams' AND dismissed_at = ''`,
    )
    .get(user.id) as unknown as IntakeTotalsRow;

  const items = getDb()
    .prepare(
      `SELECT i.id, i.source, i.sender_email, i.subject, i.created_at, i.received_at,
              i.analysis, i.skipped_reason,
              t.id AS ticket_id, t.subject AS ticket_subject,
              t.description AS ticket_description, t.status AS ticket_status
         FROM microsoft_intake_items i
         LEFT JOIN tickets t ON t.id = i.ticket_id
        WHERE i.user_id = ? AND i.source = 'teams'
          AND (? = '' OR i.subject LIKE ? OR i.sender_email LIKE ?)
          AND (? = '' OR (? = 'chamado' AND i.ticket_id IS NOT NULL) OR (? = 'aguardando' AND i.ticket_id IS NULL))
        ORDER BY i.created_at DESC, i.id DESC
        LIMIT 200`,
    )
    .all(user.id, q, `%${q}%`, `%${q}%`, situacao, situacao, situacao) as unknown as IntakeEntryRow[];

  // Remetente: o nome do usuário quando o e-mail do chat está no cadastro. Sem
  // cadastro, fica o e-mail (ou o nome do perfil do Teams, quando não há e-mail).
  const registered = getDb()
    .prepare("SELECT name, email FROM users WHERE length(trim(email)) > 0")
    .all() as Array<{ name: string; email: string }>;
  const namesByEmail = new Map(registered.map((row) => [row.email.trim().toLowerCase(), row.name]));
  const withSender = items.map((item) => ({
    ...item,
    sender_label:
      namesByEmail.get(item.sender_email.trim().toLowerCase()) ??
      (item.sender_email.trim() || item.subject),
    preview: chatPreview(item.analysis) || item.subject,
  }));

  const number = (value: number | null) => Number(value ?? 0);

  return (
    <div className="list-shell flex min-h-0 flex-col gap-4">
      <PageHeader
        title="Caixa de entrada do Teams"
        subtitle="A IA lê os chats 1:1 do Teams e prepara os chamados para você conferir."
      />

      <div className="alert-inline alert-inline-info">
        <span className="font-semibold">Módulo em desenvolvimento.</span> A leitura dos chats
        1:1 do Teams ainda está em ajustes: as conversas podem demorar a aparecer e a análise
        pode falhar. Use a caixa de entrada de e-mails enquanto o módulo não fica pronto.
      </div>

      {ok === "dispensado" ? (
        <div className="alert-inline alert-inline-success">
          Conversa dispensada. Ela saiu da lista e está na Lixeira do Teams, no menu do módulo, de
          onde pode voltar. Também volta quando chegar uma mensagem nova no mesmo chat.
        </div>
      ) : null}

      {erro === "entrada" ? (
        <div className="alert-inline alert-inline-error">
          {motivo === "registro"
            ? "Esta entrada não existe mais. Atualize a página e clique em “Gerar chamado” de novo."
            : "Não foi possível analisar a conversa agora. Confira a conta Microsoft na configuração da I.A.: a autorização pode ter expirado e é preciso conectar de novo."}
        </div>
      ) : null}

      {created !== null ? (
        <div className="alert-inline alert-inline-success">
          Verificação concluída: {created}{" "}
          {created === "1" ? "nova conversa lida" : "novas conversas lidas"}. Abra a entrada e use
          “Gerar chamado” para a IA analisar a conversa e abrir o modal do chamado.
        </div>
      ) : null}

      {connection.lastError ? (
        <div className="alert-inline alert-inline-error">{connection.lastError}</div>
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
          <dt>Chats do Teams lidos</dt>
          <dd className="text-sm font-semibold tabular-nums text-slate-900">{number(totals.read)}</dd>
        </div>
        <p className="ml-auto hidden lg:block">
          Análise em Configurações do Teams e em Administração → Configurações → I.A.
        </p>
      </dl>

      <ListToolbar
        q={q}
        placeholder="Buscar por remetente ou assunto do chat…"
        activeCount={situacao ? 1 : 0}
        clearHref="/admin/teams/entrada"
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
        <div className="flex flex-wrap items-start gap-2 border-b border-slate-200 px-5 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-slate-900">Últimas entradas analisadas</h2>
            <p className="text-xs text-slate-500">
              Cada linha mostra o chat lido e o chamado aberto (quando houve). “Gerar chamado”
              manda a IA ler o chat todo e o histórico e abre o modal do chamado com a análise.
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
            <span className="text-xs font-semibold text-slate-500">
              {items.length} {items.length === 1 ? "entrada" : "entradas"}
            </span>
            {connection.connected ? (
              <form action={syncMicrosoftIntakeAction}>
                <input type="hidden" name="origem" value="teams" />
                <PendingSubmit
                  className={`${buttonPrimary} whitespace-nowrap`}
                  icon="olho"
                  pending={{
                    title: "Verificando os chats do Teams…",
                    description:
                      "A IA está lendo as conversas 1:1 novas e registrando cada uma na lista.",
                  }}
                >
                  Verificar
                </PendingSubmit>
              </form>
            ) : (
              <Link href="/perfil" className={`${buttonPrimary} whitespace-nowrap`}>
                <Icon name="check" className="h-4 w-4" />
                Conectar conta Microsoft
              </Link>
            )}
          </div>
        </div>

        <IntakeEntriesTable
          items={withSender}
          canGenerate={canGenerate}
          canDismiss={canGenerate}
          showSender
          showSource={false}
          emptyTitle={q || situacao ? "Nenhum chat para esta busca" : "Nenhum chat do Teams analisado ainda"}
          emptyDescription={
            q || situacao
              ? "Ajuste a busca ou os filtros para ver as outras entradas."
              : "Vincule a conta Microsoft na configuração da I.A. e use “Verificar” para a IA ler os chats 1:1 do Teams."
          }
        />
      </Card>
    </div>
  );
}
