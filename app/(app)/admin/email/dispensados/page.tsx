import { requireAdmin } from "@/lib/auth";
import { listEmailMessages } from "@/lib/email";
import { listDismissedIntakeItems } from "@/lib/microsoft-intake";
import { EMAIL_DISMISSED_PATH } from "@/lib/routes";
import { Card, EmptyState, PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { LixeiraTabs } from "@/components/lixeira-tabs";
import { IntakeDismissedTable } from "@/components/intake-dismissed-table";

/**
 * E-mails dispensados: as entradas que saíram da caixa de entrada sem abrir
 * chamado. Restaurar devolve a mensagem para a caixa de entrada; nada é apagado.
 */
export default async function DismissedEmailPage({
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

  const all = listDismissedIntakeItems(admin.id, "email");
  const deletedCount = listEmailMessages("excluido").length;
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
        title="Lixeira"
        subtitle={`${all.length} ${
          all.length === 1 ? "mensagem dispensada" : "mensagens dispensadas"
        } · restaure para devolver a mensagem à caixa de entrada.`}
      />

      {ok === "restaurado" ? (
        <div className="alert-inline alert-inline-success">
          E-mail devolvido para a caixa de entrada.
        </div>
      ) : null}

      {ok === "excluido" ? (
        <div className="alert-inline alert-inline-success">
          E-mail dispensado excluído definitivamente.
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por assunto ou remetente…"
        activeCount={periodo ? 1 : 0}
        clearHref={EMAIL_DISMISSED_PATH}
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

      <LixeiraTabs
        tabs={[
          {
            href: "/admin/email/excluidos",
            label: "Mensagens excluídas",
            count: deletedCount,
            active: false,
          },
          {
            href: "/admin/email/dispensados",
            label: "E-mails dispensados",
            count: all.length,
            active: true,
          },
        ]}
      />


      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Caixa de dispensados</h2>
            <p className="text-xs text-slate-500">
              Mensagens que saíram da caixa de entrada sem abrir chamado. Dispensar não apaga
              nada do banco.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {items.length} de {all.length}
          </span>
        </div>

        {items.length ? (
          <IntakeDismissedTable items={items} />
        ) : (
          <EmptyState
            title={all.length ? "Nenhuma mensagem para esta busca" : "Nenhum e-mail dispensado"}
            description={
              all.length
                ? "Ajuste a busca para ver as outras mensagens dispensadas."
                : "Use “Dispensar” na caixa de entrada de e-mails para tirar da lista uma mensagem que não vira chamado."
            }
          />
        )}
      </Card>
    </div>
  );
}
