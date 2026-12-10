import { requireAdmin } from "@/lib/auth";
import { listEmailMessages } from "@/lib/email";
import { listDismissedIntakeItems } from "@/lib/microsoft-intake";
import { Card, EmptyState, PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { LixeiraTabs } from "@/components/lixeira-tabs";
import { EmailMessageTable } from "@/components/email/message-table";
import { EmailPreviewModal } from "@/components/email/preview-modal";

const PATH = "/admin/email/excluidos";

const OK_MESSAGES: Record<string, string> = {
  restaurado: "E-mail restaurado para a caixa de origem.",
  excluido: "E-mail apagado definitivamente, com os anexos.",
};

/** Excluídos: mensagens preservadas no banco até a restauração ou a exclusão definitiva. */
export default async function EmailDeletedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : "";
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const previewId = Number(typeof params.ver === "string" ? params.ver : 0);

  const all = listEmailMessages("excluido");
  const dismissedCount = listDismissedIntakeItems(admin.id, "email").length;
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
        title="Lixeira"
        subtitle={`${all.length} ${
          all.length === 1 ? "mensagem na lixeira" : "mensagens na lixeira"
        } · ${dismissedCount} ${
          dismissedCount === 1 ? "e-mail dispensado" : "e-mails dispensados"
        } · restaure para a caixa de origem ou apague de vez.`}
      />

      {ok && OK_MESSAGES[ok] ? (
        <div className="alert-inline alert-inline-success">{OK_MESSAGES[ok]}</div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por assunto, tipo ou categoria…"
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

      <LixeiraTabs
        tabs={[
          {
            href: "/admin/email/excluidos",
            label: "Rascunhos Excluídos",
            count: all.length,
            active: true,
          },
          {
            href: "/admin/email/dispensados",
            label: "E-mails dispensados",
            count: dismissedCount,
            active: false,
          },
        ]}
      />


      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden md:h-[calc(100dvh-20rem)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Caixa de excluídos</h2>
            <p className="text-xs text-slate-500">
              O histórico completo (corpo, destinatários, itens e anexos) fica preservado no banco
              até a exclusão definitiva.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {messages.length} de {all.length}
          </span>
        </div>

        {messages.length ? (
          <EmailMessageTable messages={messages} mode="excluido" />
        ) : (
          <EmptyState
            title={all.length ? "Nenhuma mensagem para esta busca" : "A lixeira está vazia"}
            description={
              all.length
                ? "Ajuste a busca para ver as outras mensagens excluídas."
                : "As mensagens removidas das caixas aparecem aqui e podem ser restauradas."
            }
          />
        )}
      </Card>

      {Number.isFinite(previewId) && previewId > 0 ? (
        <EmailPreviewModal
          id={previewId}
          closeHref={PATH}
          feedback={ok && OK_MESSAGES[ok] ? { kind: "ok", text: OK_MESSAGES[ok] } : undefined}
        />
      ) : null}
    </div>
  );
}
