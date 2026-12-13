import { requireAdmin } from "@/lib/auth";
import { listDismissedIntakeItems } from "@/lib/microsoft-intake";
import { WHATSAPP_DISMISSED_PATH } from "@/lib/routes";
import { Card, EmptyState, PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { IntakeDismissedTable } from "@/components/intake-dismissed-table";

/**
 * Lixeira do WhatsApp: as conversas que saíram da caixa de entrada sem abrir
 * chamado. Restaurar devolve a conversa para a caixa de entrada; excluir de vez
 * tira da lixeira. Nada é apagado ao dispensar.
 */
export default async function DismissedWhatsappPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : "";
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const rawPeriodo = typeof params.periodo === "string" ? params.periodo : "";
  const periodo = ["7", "30", "90"].includes(rawPeriodo) ? Number(rawPeriodo) : 0;
  const cutoff = periodo ? Date.now() - periodo * 86_400_000 : 0;

  const all = listDismissedIntakeItems(admin.id, "whatsapp");
  const items = all.filter(
    (item) =>
      (!periodo || Date.parse(item.dismissed_at) >= cutoff) &&
      (!q ||
        item.subject.toLowerCase().includes(q) ||
        item.sender_email.toLowerCase().includes(q)),
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Lixeira do WhatsApp"
        subtitle={`${all.length} ${
          all.length === 1 ? "conversa dispensada" : "conversas dispensadas"
        } · restaure para devolver a conversa à caixa de entrada.`}
      />

      {ok === "restaurado" ? (
        <div className="alert-inline alert-inline-success">
          Conversa devolvida para a caixa de entrada do WhatsApp.
        </div>
      ) : null}

      {ok === "excluido" ? (
        <div className="alert-inline alert-inline-success">
          Conversa dispensada excluída definitivamente.
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome ou número do contato…"
        activeCount={periodo ? 1 : 0}
        clearHref={WHATSAPP_DISMISSED_PATH}
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "mensagem", label: "Mensagem" },
              { key: "recebido", label: "Recebido em" },
              { key: "dispensado", label: "Dispensado em" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Dispensado há" htmlFor="periodo">
          <select id="periodo" name="periodo" defaultValue={rawPeriodo} className={inputClass}>
            <option value="">Qualquer período</option>
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-bold text-slate-900">Conversas dispensadas</h2>
            <p className="text-xs text-slate-500">
              Conversas que saíram da caixa de entrada sem abrir chamado. Dispensar não apaga nada
              do banco.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {items.length} de {all.length}
          </span>
        </div>

        {items.length ? (
          <IntakeDismissedTable items={items} source="whatsapp" />
        ) : (
          <EmptyState
            title={all.length ? "Nenhuma conversa para esta busca" : "Nenhuma conversa dispensada"}
            description={
              all.length
                ? "Ajuste a busca para ver as outras conversas dispensadas."
                : "Use “Dispensar” na caixa de entrada do WhatsApp para tirar da lista uma conversa que não vira chamado."
            }
          />
        )}
      </Card>
    </div>
  );
}
