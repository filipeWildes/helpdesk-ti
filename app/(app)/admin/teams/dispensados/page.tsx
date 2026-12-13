import { requireAdmin } from "@/lib/auth";
import { listDismissedIntakeItems } from "@/lib/microsoft-intake";
import { TEAMS_DISMISSED_PATH } from "@/lib/routes";
import { Card, EmptyState, PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { IntakeDismissedTable } from "@/components/intake-dismissed-table";

/**
 * Lixeira do Teams: os chats que saíram da caixa de entrada sem abrir chamado.
 * Restaurar devolve o chat para a caixa de entrada; excluir de vez tira da
 * lixeira. Um chat dispensado também volta sozinho quando chega mensagem nova.
 */
export default async function DismissedTeamsPage({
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

  const all = listDismissedIntakeItems(admin.id, "teams");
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
        title="Lixeira do Teams"
        subtitle={`${all.length} ${
          all.length === 1 ? "chat dispensado" : "chats dispensados"
        } · restaure para devolver o chat à caixa de entrada.`}
      />

      {ok === "restaurado" ? (
        <div className="alert-inline alert-inline-success">
          Chat devolvido para a caixa de entrada do Teams.
        </div>
      ) : null}

      {ok === "excluido" ? (
        <div className="alert-inline alert-inline-success">
          Chat dispensado excluído definitivamente.
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por remetente ou assunto do chat…"
        activeCount={periodo ? 1 : 0}
        clearHref={TEAMS_DISMISSED_PATH}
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
            <h2 className="font-bold text-slate-900">Chats dispensados</h2>
            <p className="text-xs text-slate-500">
              Chats que saíram da caixa de entrada sem abrir chamado. Dispensar não apaga nada do
              banco; uma mensagem nova no chat devolve ele sozinho para a lista.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {items.length} de {all.length}
          </span>
        </div>

        {items.length ? (
          <IntakeDismissedTable items={items} source="teams" />
        ) : (
          <EmptyState
            title={all.length ? "Nenhum chat para esta busca" : "Nenhum chat dispensado"}
            description={
              all.length
                ? "Ajuste a busca para ver os outros chats dispensados."
                : "Use “Dispensar” na caixa de entrada do Teams para tirar da lista um chat que não vira chamado."
            }
          />
        )}
      </Card>
    </div>
  );
}
