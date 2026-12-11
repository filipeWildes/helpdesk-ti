import Link from "next/link";
import { syncMicrosoftIntakeAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { microsoftConnection } from "@/lib/microsoft";
import { Card, ListHeader, PageHeader, buttonPrimary, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { Icon } from "@/components/icons";
import { IntakeEntriesTable, type IntakeEntryRow } from "@/components/intake-table";
import { PendingSubmit } from "@/components/email/pending-submit";

/**
 * Caixa de saída do módulo E-mail: a IA lê os e-mails que a conta Microsoft
 * enviou (pasta de enviados) e registra cada mensagem. O chamado só é aberto
 * quando o administrador/técnico clica em “Gerar chamado” na entrada, como na
 * caixa de entrada. Quem escreveu a mensagem é o dono da conta vinculada.
 */
export default async function EmailOutboxPage({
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
        WHERE i.user_id = ? AND i.source = 'email-out' AND i.dismissed_at = ''
          AND (? = '' OR i.subject LIKE ? OR i.sender_email LIKE ?)
          AND (? = '' OR (? = 'chamado' AND i.ticket_id IS NOT NULL) OR (? = 'aguardando' AND i.ticket_id IS NULL))
        ORDER BY i.created_at DESC, i.id DESC
        LIMIT 200`,
    )
    .all(user.id, q, `%${q}%`, `%${q}%`, situacao, situacao, situacao) as unknown as IntakeEntryRow[];

  return (
    <div className="list-shell flex min-h-0 flex-col gap-4">
      <PageHeader
        title="Caixa de saída de e-mails"
        subtitle="A IA lê os e-mails enviados pela conta Microsoft e prepara os chamados para você conferir."
      />
      {erro === "entrada" ? (
        <div className="alert-inline alert-inline-error">
          {motivo === "registro"
            ? "Esta entrada não existe mais. Atualize a página e clique em “Gerar chamado” de novo."
            : "Não foi possível analisar a mensagem agora. Confira a conta Microsoft na configuração da I.A.: a autorização pode ter expirado e é preciso conectar de novo."}
        </div>
      ) : null}

      {created !== null ? (
        <div className="alert-inline alert-inline-success">
          Verificação concluída: {created}{" "}
          {created === "1" ? "envio lido" : "envios lidos"}. Abra a entrada e use
          “Gerar chamado” para a IA analisar a mensagem e abrir o modal do chamado.
        </div>
      ) : null}

      {connection.lastError ? (
        <div className="alert-inline alert-inline-error">{connection.lastError}</div>
      ) : null}

      <ListToolbar
        q={q}
        placeholder="Buscar por assunto ou destinatário…"
        activeCount={situacao ? 1 : 0}
        clearHref="/admin/email/saida"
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
          title="Últimos envios analisados"
          hint="Cada linha mostra o e-mail enviado e o chamado aberto (quando houve). “Gerar chamado” manda a IA ler a mensagem e abre o modal do chamado."
          count={`${items.length} ${items.length === 1 ? "envio" : "envios"}`}
          right={
            connection.connected ? (
              <form action={syncMicrosoftIntakeAction}>
                <input type="hidden" name="origem" value="email-out" />
                <PendingSubmit
                  className={`${buttonPrimary} whitespace-nowrap`}
                  icon="olho"
                  pending={{
                    title: "Verificando os e-mails enviados…",
                    description:
                      "A IA está lendo as mensagens novas da pasta de enviados e registrando cada uma na lista.",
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
          items={items}
          canGenerate={canGenerate}
          emptyTitle={q || situacao ? "Nenhum envio para esta busca" : "Nenhum envio analisado ainda"}
          emptyDescription={
            q || situacao
              ? "Ajuste a busca ou os filtros para ver as outras entradas."
              : "Vincule a conta Microsoft na configuração da I.A. e use “Verificar” para a IA ler os e-mails enviados."
          }
        />
      </Card>
    </div>
  );
}
