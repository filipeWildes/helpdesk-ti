import { undoSupplyMovementAction } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import {
  isEffectiveMovement,
  listPrintSupplies,
  listPrinters,
  listSupplyMovements,
} from "@/lib/queries";
import { ConfirmAction } from "@/components/confirm-action";
import { Card, PageHeader, StatCard, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import {
  MOVEMENT_KINDS,
  formatDateTime,
  formatRelative,
  supplyUnitLabel,
} from "@/lib/types";

const ERROR_MESSAGES: Record<string, string> = {
  dados: "Movimentação não encontrada ou dados inválidos.",
  estoque_desfazer:
    "O saldo atual não cobre o lançamento inverso. Registre a reposição antes de desfazer esta entrada.",
  desfeita: "Esta movimentação já foi desfeita e o histórico foi preservado.",
  desfazer: "Não foi possível desfazer a movimentação. Nenhum registro foi alterado.",
};

const OK_MESSAGES: Record<string, string> = {
  desfeito: "Movimentação desfeita com um lançamento inverso. O histórico foi mantido.",
};

export default async function PrintingMovementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const supplies = listPrintSupplies();
  const printers = listPrinters().filter((printer) => printer.active === 1);
  const allMovements = listSupplyMovements({ limit: 100000 });
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const kindFilter = typeof params.tipo === "string" ? params.tipo : "";
  const supplyFilter = typeof params.insumo === "string" ? params.insumo : "";
  const printerFilter = typeof params.impressora === "string" ? params.impressora : "";
  const filteredMovements = allMovements.filter((movement) => {
    const matchesQ =
      !q ||
      [movement.supply_name, movement.printer_name, movement.actor_name, movement.notes]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesKind = !kindFilter || movement.kind === kindFilter;
    const matchesSupply = !supplyFilter || movement.supply_id === Number(supplyFilter);
    const matchesPrinter = !printerFilter || movement.printer_id === Number(printerFilter);
    return matchesQ && matchesKind && matchesSupply && matchesPrinter;
  });
  const movements = filteredMovements.slice(0, 200);

  const effectiveMovements = allMovements.filter(isEffectiveMovement);
  const entries = effectiveMovements.filter((movement) => movement.kind === "entrada");
  const exits = effectiveMovements.filter((movement) => movement.kind === "saida");
  const entriesQuantity = entries.reduce((sum, movement) => sum + movement.quantity, 0);
  const exitsQuantity = exits.reduce((sum, movement) => sum + movement.quantity, 0);
  const movedSupplies = new Set(allMovements.map((movement) => movement.supply_id)).size;
  const lastMovement = allMovements[0];
  const undoneCount = allMovements.length - effectiveMovements.length;

  const error = typeof params.erro === "string" ? params.erro : null;
  const ok = typeof params.ok === "string" ? params.ok : null;

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Movimentações"
        subtitle="Histórico de entradas e saídas dos insumos de impressão, com impressora, responsável e observações."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Movimentações registradas"
          value={allMovements.length}
          hint={`${effectiveMovements.length} válidas · ${undoneCount} desfeitas/ajustes`}
          icon="filas"
          tone="indigo"
        />
        <StatCard
          label="Entradas"
          value={entriesQuantity}
          hint={`${entries.length} registro${entries.length === 1 ? "" : "s"} de compra`}
          icon="novo"
          tone="emerald"
        />
        <StatCard
          label="Saídas"
          value={exitsQuantity}
          hint={`${exits.length} registro${exits.length === 1 ? "" : "s"} de consumo`}
          icon="impressao"
          tone="sky"
        />
        <StatCard
          label="Insumos movimentados"
          value={movedSupplies}
          hint={
            lastMovement
              ? `Última ${formatRelative(lastMovement.created_at)}`
              : "Nenhuma movimentação ainda"
          }
          icon="relatorio"
          tone={movedSupplies ? "amber" : "slate"}
        />
      </div>

      {error ? (
        <div className="alert-inline alert-inline-error">
          {ERROR_MESSAGES[error] ?? "Não foi possível concluir a operação."}
        </div>
      ) : null}
      {ok ? (
        <div className="alert-inline alert-inline-success">
          {OK_MESSAGES[ok] ?? "Alterações salvas."}
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por insumo, impressora, responsável ou observação…"
        activeCount={[kindFilter, supplyFilter, printerFilter].filter(Boolean).length}
        clearHref="/admin/impressao/movimentacoes"
        showImageToggle={false}
        right={
          <ColumnPicker
            columns={[
              { key: "data", label: "Data" },
              { key: "insumo", label: "Insumo" },
              { key: "tipo", label: "Tipo" },
              { key: "qtd", label: "Qtd." },
              { key: "impressora", label: "Impressora" },
              { key: "responsavel", label: "Responsável" },
              { key: "observacao", label: "Observação" },
              { key: "acoes", label: "Ações" },
            ]}
            storageKey="movimentacoes"
          />
        }
      >
        <FilterField label="Tipo" htmlFor="m-tipo">
          <select id="m-tipo" name="tipo" defaultValue={kindFilter} className={inputClass}>
            <option value="">Todos</option>
            {MOVEMENT_KINDS.map((kind) => (
              <option key={kind.value} value={kind.value}>{kind.label}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Insumo" htmlFor="m-insumo">
          <select id="m-insumo" name="insumo" defaultValue={supplyFilter} className={inputClass}>
            <option value="">Todos</option>
            {supplies.map((supply) => (
              <option key={supply.id} value={supply.id}>{supply.name}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Impressora" htmlFor="m-impressora">
          <select id="m-impressora" name="impressora" defaultValue={printerFilter} className={inputClass}>
            <option value="">Todas</option>
            {printers.map((printer) => (
              <option key={printer.id} value={printer.id}>{printer.name}</option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold text-slate-900">Histórico de movimentações</h2>
          <p className="text-xs text-slate-500">
            As 200 mais recentes, com responsável e observação.
          </p>
        </div>
        {movements.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="data" className="px-5 py-3">Data</th>
                  <th data-column="insumo" className="px-3 py-3">Insumo</th>
                  <th data-column="tipo" className="px-3 py-3">Tipo</th>
                  <th data-column="qtd" className="px-3 py-3">Qtd.</th>
                  <th data-column="impressora" className="px-3 py-3">Impressora</th>
                  <th data-column="responsavel" className="px-3 py-3">Responsável</th>
                  <th data-column="observacao" className="px-3 py-3">Observação</th>
                  <th data-column="acoes" className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((movement) => (
                  <tr key={movement.id} className="align-top hover:bg-slate-50">
                    <td data-column="data" className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                      {formatDateTime(movement.created_at)}
                      <span className="block text-[11px] text-slate-400">
                        {formatRelative(movement.created_at)}
                      </span>
                    </td>
                    <td data-column="insumo" className="px-3 py-3 text-slate-700">{movement.supply_name}</td>
                    <td data-column="tipo" className="px-3 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                            movement.kind === "entrada"
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                              : "bg-indigo-50 text-indigo-700 ring-indigo-200"
                          }`}
                        >
                          {MOVEMENT_KINDS.find((kind) => kind.value === movement.kind)?.label ??
                            movement.kind}
                        </span>
                        {movement.reversal_of_id ? (
                          <span className="text-[11px] font-medium text-amber-700">
                            Ajuste de desfazer
                          </span>
                        ) : null}
                        {movement.reversed_at ? (
                          <span className="text-[11px] font-medium text-slate-500">Desfeita</span>
                        ) : null}
                      </div>
                    </td>
                    <td data-column="qtd" className="px-3 py-3 text-slate-700">
                      {movement.quantity} {supplyUnitLabel(movement.unit).toLowerCase()}
                    </td>
                    <td data-column="impressora" className="px-3 py-3 text-slate-600">
                      {movement.printer_name ?? "—"}
                    </td>
                    <td data-column="responsavel" className="px-3 py-3 text-slate-600">{movement.actor_name ?? "—"}</td>
                    <td data-column="observacao" className="px-3 py-3 text-slate-600">{movement.notes || "—"}</td>
                    <td data-column="acoes" className="px-5 py-3 text-right">
                      <div className="flex justify-end">
                        {movement.reversal_of_id ? (
                          <span className="text-xs text-slate-500">Lançamento compensatório</span>
                        ) : movement.reversed_at ? (
                          <span className="text-xs text-slate-500">
                            Desfeita em {formatDateTime(movement.reversed_at)}
                          </span>
                        ) : (
                          <ConfirmAction
                            action={undoSupplyMovementAction}
                            fields={{ movement_id: movement.id, return_to: "movimentacoes" }}
                            label="Desfazer"
                            icon="voltar"
                            tone="primary"
                            title="Desfazer movimentação"
                            description={`${movement.supply_name} · ${movement.quantity} ${supplyUnitLabel(movement.unit).toLowerCase()}`}
                            warning={`Será criado um lançamento inverso de ${
                              movement.kind === "entrada" ? "saída" : "entrada"
                            } com a mesma quantidade. O registro original e todo o histórico serão mantidos.`}
                            confirmLabel="Desfazer movimentação"
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Nenhuma movimentação registrada
            </p>
            <p className="mt-1 text-sm text-slate-500">
              As entradas e saídas registradas pela lista de insumos aparecem aqui.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}
