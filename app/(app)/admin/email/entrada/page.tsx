import Link from "next/link";
import { syncMicrosoftIntakeAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { microsoftConnection } from "@/lib/microsoft";
import { emailPurchaseMonthSummary } from "@/lib/microsoft-intake";
import { Card, ListHeader, PageHeader, buttonPrimary, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { Icon } from "@/components/icons";
import { IntakeEntriesTable, type IntakeEntryRow } from "@/components/intake-table";
import { PendingSubmit } from "@/components/email/pending-submit";

/**
 * Caixa de entrada do módulo E-mail: a IA lê os e-mails da caixa de entrada da
 * conta Microsoft vinculada e registra cada mensagem. O chamado só é aberto
 * quando o administrador/técnico clica em “Gerar chamado” na entrada, que abre
 * o modal do chamado com a análise da IA. A conferência da conta fica no painel
 * de configuração da I.A.; aqui ficam só a lista e o botão de verificar.
 */
export default async function EmailInboxPage({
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
  const connection = microsoftConnection(user.id);

  const items = getDb()
    .prepare(
      `SELECT i.id, i.source, i.sender_email, i.subject, i.created_at, i.received_at,
              i.analysis, i.skipped_reason,
              t.id AS ticket_id, t.subject AS ticket_subject,
              t.description AS ticket_description, t.status AS ticket_status
         FROM microsoft_intake_items i
         LEFT JOIN tickets t ON t.id = i.ticket_id
        WHERE i.user_id = ? AND i.source = 'email' AND i.dismissed_at = ''
          AND (? = '' OR i.subject LIKE ? OR i.sender_email LIKE ?)
          AND (? = '' OR (? = 'chamado' AND i.ticket_id IS NOT NULL) OR (? = 'aguardando' AND i.ticket_id IS NULL))
        ORDER BY i.created_at DESC, i.id DESC
        LIMIT 200`,
    )
    .all(user.id, q, `%${q}%`, `%${q}%`, situacao, situacao, situacao) as unknown as IntakeEntryRow[];

  // Valor da requisição de compra extraído pela IA, mostrado junto da mensagem.
  const rows = items.map((item) => {
    let purchaseAmount: number | null = null;
    try {
      const parsed = JSON.parse(item.analysis ?? "") as {
        intake?: { purchaseAmount?: unknown };
      };
      if (typeof parsed?.intake?.purchaseAmount === "number") {
        purchaseAmount = parsed.intake.purchaseAmount;
      }
    } catch {
      purchaseAmount = null;
    }
    return { ...item, purchase_amount: purchaseAmount };
  });
  const purchaseMonth = emailPurchaseMonthSummary(user.id);
  const purchaseTotal = purchaseMonth.total.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

  return (
    <>
      <div className="list-shell flex min-h-0 flex-col gap-4">
        <PageHeader
          title="Caixa de entrada de e-mails"
          subtitle="A IA lê os e-mails da caixa de entrada, identifica requisições de compras e prepara os chamados para você conferir."
        />
        {erro === "entrada" ? (
          <div className="alert-inline alert-inline-error">
            {motivo === "registro"
              ? "Esta entrada não existe mais. Atualize a página e clique em “Gerar chamado” de novo."
              : "Não foi possível analisar a mensagem agora. Confira a conta Microsoft na configuração da I.A.: a autorização pode ter expirado e é preciso conectar de novo."}
          </div>
        ) : null}

        {ok === "dispensado" ? (
          <div className="alert-inline alert-inline-success">
            E-mail dispensado. Ele saiu da lista e está em E-mail dispensados, no menu do módulo
            E-mail, de onde pode voltar para a caixa de entrada.
          </div>
        ) : null}

        {created !== null ? (
          <div className="alert-inline alert-inline-success">
            Verificação concluída: {created}{" "}
            {created === "1" ? "nova entrada lida" : "novas entradas lidas"}. Abra a entrada e use
            “Gerar chamado” para a IA analisar a mensagem e abrir o modal do chamado.
          </div>
        ) : null}

        {connection.lastError ? (
          <div className="alert-inline alert-inline-error">{connection.lastError}</div>
        ) : null}

        <dl className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-1 px-1 text-xs text-slate-500">
          <div className="flex items-baseline gap-1.5">
            <dt>Requisições de compra no mês</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-900">
              {purchaseMonth.count}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt>Valor estimado ({purchaseMonth.label})</dt>
            <dd className="text-sm font-semibold tabular-nums text-emerald-700">{purchaseTotal}</dd>
          </div>
          <p className="ml-auto hidden lg:block">
            Soma dos valores totais extraídos pela IA dos e-mails analisados no mês.
          </p>
        </dl>

        <ListToolbar
          q={q}
          placeholder="Buscar por assunto ou remetente…"
          activeCount={situacao ? 1 : 0}
          clearHref="/admin/email/entrada"
          right={
            <ColumnPicker
              columns={[
                { key: "numero", label: "Nº" },
                { key: "origem", label: "Origem" },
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
            hint="Cada linha mostra o e-mail lido e o chamado aberto (quando houve). “Gerar chamado” manda a IA ler a mensagem e abre o modal do chamado."
            count={`${items.length} ${items.length === 1 ? "entrada" : "entradas"}`}
            right={
              connection.connected ? (
                <form action={syncMicrosoftIntakeAction}>
                  <input type="hidden" name="origem" value="email" />
                  <PendingSubmit
                    className={`${buttonPrimary} whitespace-nowrap`}
                    icon="olho"
                    pending={{
                      title: "Verificando os e-mails…",
                      description:
                        "A IA está lendo as mensagens novas da caixa de entrada e registrando cada uma na lista.",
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
              )
            }
          />

          <IntakeEntriesTable
            items={rows}
            canGenerate={canGenerate}
            canDismiss={canGenerate}
            emptyTitle={q || situacao ? "Nenhum e-mail para esta busca" : "Nenhum e-mail analisado ainda"}
            emptyDescription={
              q || situacao
                ? "Ajuste a busca ou os filtros para ver as outras entradas."
                : "Vincule a conta Microsoft na configuração da I.A. e use “Verificar” para a IA ler os e-mails."
            }
          />
        </Card>
      </div>
    </>
  );
}
