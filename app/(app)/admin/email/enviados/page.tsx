import { requireAdmin } from "@/lib/auth";
import { listEmailMessages } from "@/lib/email";
import { Card, EmptyState, PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { EmailMessageTable } from "@/components/email/message-table";
import { EmailPreviewModal } from "@/components/email/preview-modal";

const PATH = "/admin/email/enviados";

const OK_MESSAGES: Record<string, string> = {
  enviado:
    "E-mail enviado pelo Microsoft 365. Ele também foi salvo na pasta de enviados do remetente.",
  excluido: "E-mail movido para a caixa de excluídos.",
};

const ERROR_MESSAGES: Record<string, string> = {
  "sem-remetente":
    "Esta conta não tem e-mail no cadastro, então não pode enviar e-mail. Peça ao administrador para preencher o e-mail do seu cadastro; o e-mail remetente configurado não é usado como reserva.",
  "ja-enviado": "Este e-mail já foi enviado. Consulte o registro nesta caixa.",
  "nao-encontrado": "Este e-mail não está mais disponível. Atualize a página e tente novamente.",
};

/** Enviados: cada envio confirmado pelo Microsoft Graph, com destinatários e itens. */
export default async function EmailSentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : "";
  const erro = typeof params.erro === "string" ? params.erro : "";
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const previewId = Number(typeof params.ver === "string" ? params.ver : 0);

  const all = listEmailMessages("enviado");
  const tipo = typeof params.tipo === "string" ? params.tipo : "";
  const tipos = [...new Set(all.map((message) => message.type_label))].sort();
  const messages = all.filter(
    (message) =>
      (!tipo || message.type_label === tipo) &&
      (!q ||
      message.subject.toLowerCase().includes(q) ||
      message.type_label.toLowerCase().includes(q) ||
      (message.area_label ?? "").toLowerCase().includes(q)),
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="E-mails enviados"
        subtitle={`${all.length} ${
          all.length === 1 ? "e-mail enviado" : "e-mails enviados"
        } · o remetente também guarda a mensagem na pasta de enviados.`}
      />

      {ok && OK_MESSAGES[ok] ? (
        <div className="alert-inline alert-inline-success">{OK_MESSAGES[ok]}</div>
      ) : null}

      {erro && ERROR_MESSAGES[erro] ? (
        <div className="alert-inline alert-inline-error">{ERROR_MESSAGES[erro]}</div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por assunto, tipo, categoria ou destinatário…"
        activeCount={tipo ? 1 : 0}
        clearHref={PATH}
        right={<ColumnPicker />}
      >
        <FilterField label="Modelo" htmlFor="tipo">
          <select id="tipo" name="tipo" defaultValue={tipo} className={inputClass}>
            <option value="">Todos os modelos</option>
            {tipos.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Histórico de envios</h2>
            <p className="text-xs text-slate-500">
              Registro preservado no banco, com destinatários, cópias, itens e anexos.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {messages.length} de {all.length}
          </span>
        </div>

        {messages.length ? (
          <EmailMessageTable messages={messages} mode="enviado" />
        ) : (
          <EmptyState
            title={all.length ? "Nenhum envio para esta busca" : "Nenhum e-mail enviado"}
            description={
              all.length
                ? "Ajuste a busca para ver os outros envios."
                : "Os envios confirmados pelo Microsoft 365 aparecem aqui com data, destinatários e anexos."
            }
          />
        )}
      </Card>

      {Number.isFinite(previewId) && previewId > 0 ? (
        <EmailPreviewModal
          id={previewId}
          closeHref={PATH}
          feedback={
            erro && ERROR_MESSAGES[erro]
              ? { kind: "erro", text: ERROR_MESSAGES[erro] }
              : ok && OK_MESSAGES[ok]
                ? { kind: "ok", text: OK_MESSAGES[ok] }
                : undefined
          }
        />
      ) : null}
    </div>
  );
}
