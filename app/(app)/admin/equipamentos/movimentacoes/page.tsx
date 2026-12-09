import { requireStaff } from "@/lib/auth";
import { listActivityActions, listActivityLogs } from "@/lib/activity";
import { EQUIPMENT_MOVEMENTS_PATH } from "@/lib/routes";
import { Card, EmptyState, ListHeader, PageHeader, inputClass } from "@/components/ui";
import { SectionPanel, equipmentSectionItems } from "@/components/section-panel";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { formatDateTime } from "@/lib/types";

/**
 * Movimentações de equipamentos: o histórico completo de alterações feitas nos
 * equipamentos — cadastro, edição, exclusão e mudanças de status, responsável,
 * local e demais campos. Cada linha vem do log geral de atividades.
 */
export default async function EquipmentMovementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const tipo = typeof params.tipo === "string" ? params.tipo : "";

  const actions = listActivityActions("equipamento");
  const logs = listActivityLogs({
    kind: "equipamento",
    action: tipo,
    q,
    limit: 300,
  });

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Movimentações de equipamentos"
        subtitle="Todo cadastro, edição, exclusão e mudança de status ou responsável nos equipamentos, com o responsável pela alteração."
      />

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por equipamento, alteração, responsável ou detalhe…"
        activeCount={tipo ? 1 : 0}
        clearHref={EQUIPMENT_MOVEMENTS_PATH}
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "data", label: "Data" },
              { key: "equipamento", label: "Equipamento" },
              { key: "alteracao", label: "Alteração" },
              { key: "resumo", label: "Resumo" },
              { key: "responsavel", label: "Responsável" },
              { key: "detalhes", label: "Detalhes" },
            ]}
          />
        }
      >
        <FilterField label="Alteração" htmlFor="tipo">
          <select id="tipo" name="tipo" defaultValue={tipo} className={inputClass}>
            <option value="">Todas</option>
            {actions.map((action) => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      <SectionPanel active={EQUIPMENT_MOVEMENTS_PATH} items={equipmentSectionItems} variant="tabs" />

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Histórico de alterações"
          hint="Cadastro, edição, exclusão e mudança de status de cada equipamento."
          count={`${logs.length} ${logs.length === 1 ? "alteração" : "alterações"}`}
        />
        {logs.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">
                    Nº
                  </th>
                  <th data-column="data" className="px-3 py-3">Data</th>
                  <th data-column="equipamento" className="px-5 py-3">Equipamento</th>
                  <th data-column="alteracao" className="px-3 py-3">Alteração</th>
                  <th data-column="resumo" className="px-3 py-3">Resumo</th>
                  <th data-column="responsavel" className="px-3 py-3">Responsável</th>
                  <th data-column="detalhes" className="px-5 py-3">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="align-middle hover:bg-slate-50">
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td
                      data-column="data"
                      className="whitespace-nowrap px-3 py-3 text-xs text-slate-500"
                    >
                      {formatDateTime(log.created_at)}
                    </td>
                    <td data-column="equipamento" className="px-5 py-3 font-medium text-slate-800">
                      {log.equipment_name || "—"}
                    </td>
                    <td data-column="alteracao" className="whitespace-nowrap px-3 py-3">
                      <span className="inline-flex items-center rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700 ring-1 ring-inset ring-violet-200">
                        {log.action}
                      </span>
                    </td>
                    <td data-column="resumo" className="px-3 py-3 text-slate-700">
                      {log.summary}
                    </td>
                    <td data-column="responsavel" className="px-3 py-3 text-slate-600">
                      {log.actor_name || "—"}
                    </td>
                    <td data-column="detalhes" className="px-5 py-3 text-xs text-slate-600">
                      {log.detail || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Nenhuma movimentação de equipamento"
            description="Cadastros, edições e mudanças de status ou responsável nos equipamentos aparecem aqui."
          />
        )}
      </Card>
    </div>
  );
}
