import { createSupplyMovementAction, undoSupplyMovementAction } from "@/lib/actions";
import { requireStaff } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import {
  listEquipment,
  listPrintSupplies,
  listPrinters,
  listSectors,
  listSupplyMovements,
  listUsers,
} from "@/lib/queries";
import { SUPPLIES_MOVEMENTS_PATH } from "@/lib/routes";
import { supplyAreaConfig } from "@/lib/supply-area";
import { SectionPanel, supplySectionItems } from "@/components/section-panel";
import { ConfirmAction } from "@/components/confirm-action";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ItMovementFields } from "@/components/it-movement-fields";
import { PaperMovementFields } from "@/components/paper-movement-fields";
import { Icon } from "@/components/icons";
import { Card, ListHeader, PageHeader, buttonPrimary, inputClass, labelClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import {
  MOVEMENT_KINDS,
  formatDateOnly,
  formatDateTime,
  formatRelative,
  printerKindLabel,
  supplyUnitLabel,
  todayDateValue,
  type SupplyArea,
} from "@/lib/types";

const ERROR_MESSAGES: Record<string, string> = {
  dados: "Movimentação não encontrada ou dados inválidos.",
  estoque: "Saldo insuficiente para registrar essa saída.",
  estoque_desfazer:
    "O saldo atual não cobre o lançamento inverso. Registre a reposição antes de desfazer esta entrada.",
  desfeita: "Esta movimentação já foi desfeita e o histórico foi preservado.",
  desfazer: "Não foi possível desfazer a movimentação. Nenhum registro foi alterado.",
  permissao: "Esta movimentação é de um insumo de filial que não está sob sua responsabilidade.",
};

const OK_MESSAGES: Record<string, string> = {
  desfeito: "Movimentação desfeita com um lançamento inverso. O histórico foi mantido.",
  movimentacao: "Movimentação registrada. O saldo do insumo foi atualizado.",
};

/** Histórico de entradas e saídas de uma área (impressão ou informática). */
export async function SupplyMovementsView({
  area,
  params,
}: {
  area: SupplyArea | "todos";
  params: Record<string, string | string[] | undefined>;
}) {
  const user = await requireStaff();
  // Nome da área na coluna e no filtro da tela unificada.
  const areaName = (value: SupplyArea) =>
    value === "impressao" ? "Impressão" : "Informática";
  // Na tela unificada, a lista e o histórico trazem as duas áreas de insumos.
  const isAll = area === "todos";
  const config = isAll
    ? { label: "Insumos", noun: "insumos", movementsPath: SUPPLIES_MOVEMENTS_PATH }
    : supplyAreaConfig(area);
  const isPrinting = area === "impressao";
  // Técnico: só as movimentações dos insumos das filiais pelas quais responde.
  const scope = branchScope(user);
  const options: { area?: SupplyArea; branchIds?: number[] } = {
    ...(scope ? { branchIds: scope } : {}),
  };
  if (!isAll) options.area = area;
  const supplies = listPrintSupplies(options);
  const printers = isPrinting || isAll
    ? listPrinters(options).filter((printer) => printer.active === 1)
    : [];
  const allMovements = listSupplyMovements({ limit: 100000, ...options });
  // Papel A4 (impressão) e insumos de informática pedem setor e usuário de destino.
  const sectors = listSectors();
  const requesters = listUsers()
    .filter((item) => item.active === 1)
    .map((item) => ({
      id: item.id,
      name: item.name,
      login: item.login,
      detail: item.sector_name ?? undefined,
    }));
  // Equipamentos que podem receber um insumo de informática.
  const equipments = isPrinting
    ? []
    : listEquipment(scope ? { branchIds: scope } : {})
        .filter((item) => item.category !== "impressora" && item.status !== "descartado")
        .map((item) => ({
          id: item.id,
          name: item.name,
          detail: [item.branch_name, item.sector_name].filter(Boolean).join(" · ") || undefined,
        }));
  const paperSupplyIds = supplies
    .filter((supply) => supply.category === "papel")
    .map((supply) => supply.id);
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const kindFilter = typeof params.tipo === "string" ? params.tipo : "";
  const areaFilter = isAll && typeof params.area === "string" ? params.area : "";
  const supplyFilter = typeof params.insumo === "string" ? params.insumo : "";
  const printerFilter = typeof params.impressora === "string" ? params.impressora : "";
  // Atalho dos quadros do painel: filtro pela impressora já pelo nome.
  const printerNameFilter =
    typeof params.impressoraNome === "string" ? params.impressoraNome.trim() : "";
  const filteredMovements = allMovements.filter((movement) => {
    const matchesQ =
      !q ||
      [
        movement.supply_name,
        movement.printer_name,
        movement.equipment_name,
        movement.actor_name,
        movement.sector_name,
        movement.requester_name,
        movement.notes,
      ]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesKind = !kindFilter || movement.kind === kindFilter;
    const matchesArea = !areaFilter || movement.area === areaFilter;
    const matchesSupply = !supplyFilter || movement.supply_id === Number(supplyFilter);
    const matchesPrinter =
      (!printerFilter || movement.printer_id === Number(printerFilter)) &&
      (!printerNameFilter || movement.printer_name === printerNameFilter);
    return matchesQ && matchesKind && matchesArea && matchesSupply && matchesPrinter;
  });
  const movements = filteredMovements.slice(0, 200);

  // Registro de uma nova entrada/saída direto do histórico, com o insumo escolhido
  // no próprio formulário (o mesmo livro usado pela lista de insumos).
  const movementForm = (
    <form action={createSupplyMovementAction} className="space-y-3">
      <input type="hidden" name="return_to" value="movimentacoes" />
      <input type="hidden" name="area" value={isAll ? "" : area} />
      <div>
        <label className={labelClass} htmlFor="mov-supply">
          Insumo
        </label>
        <select id="mov-supply" name="supply_id" required defaultValue="" className={inputClass}>
          <option value="" disabled>
            Selecione o insumo
          </option>
          {supplies.map((supply) => (
            <option key={supply.id} value={supply.id}>
              {supply.name}
              {isAll ? ` · ${areaName(supply.area)}` : ""} · saldo {supply.stock}{" "}
              {supplyUnitLabel(supply.unit).toLowerCase()}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="mov-kind">
            Tipo
          </label>
          <select id="mov-kind" name="kind" defaultValue="saida" className={inputClass}>
            {MOVEMENT_KINDS.map((kind) => (
              <option key={kind.value} value={kind.value}>
                {kind.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="mov-quantity">
            Quantidade
          </label>
          <input
            id="mov-quantity"
            name="quantity"
            type="number"
            min={1}
            step={1}
            defaultValue={1}
            required
            className={inputClass}
          />
        </div>
      </div>
      {isPrinting || isAll ? (
        <PaperMovementFields
          sectors={sectors}
          users={requesters}
          defaultDate={todayDateValue()}
          idPrefix="mov-paper"
          supplySelectId="mov-supply"
          paperSupplyIds={paperSupplyIds}
        />
      ) : null}
      {!isPrinting ? (
        <ItMovementFields
          sectors={sectors}
          users={requesters}
          equipments={equipments}
          idPrefix="mov-it"
        />
      ) : null}
      {isAll ? (
        <p className="text-xs text-slate-500">
          Setor, usuário e equipamento valem para os insumos de informática; a data vale para o
          papel A4.
        </p>
      ) : null}
      {isPrinting || isAll ? (
        <div>
          <label className={labelClass} htmlFor="mov-printer">
            Impressora (opcional)
          </label>
          <select id="mov-printer" name="printer_id" defaultValue="" className={inputClass}>
            <option value="">Não vincular</option>
            {printers.map((printer) => (
              <option key={printer.id} value={printer.id}>
                {printer.name} · {printerKindLabel(printer.kind)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div>
        <label className={labelClass} htmlFor="mov-notes">
          Observações
        </label>
        <input
          id="mov-notes"
          name="notes"
          placeholder={
            isPrinting
              ? "Ex.: reposição de compra ou troca em impressora"
              : "Ex.: reposição de compra ou troca de periférico"
          }
          className={inputClass}
        />
      </div>
      <p className="text-xs text-slate-500">
        A movimentação fica registrada no histórico e o saldo é recalculado pelo livro de entradas e
        saídas.
      </p>
      <div className="flex justify-end gap-2 pt-1">
        <ModalCancel />
        <button type="submit" className={buttonPrimary}>
          <Icon name="check" className="h-4 w-4" />
          Registrar movimentação
        </button>
      </div>
    </form>
  );

  const error = typeof params.erro === "string" ? params.erro : null;
  const ok = typeof params.ok === "string" ? params.ok : null;

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Movimentações"
        subtitle={
          isAll
            ? "Histórico de entradas e saídas dos insumos de impressão e de informática, com responsável e observações."
            : isPrinting
              ? `Histórico de entradas e saídas dos insumos de ${config.noun}, com impressora, responsável e observações.`
              : `Histórico de entradas e saídas dos insumos de ${config.noun}, com responsável e observações.`
        }
      />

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
        placeholder={
          isPrinting
            ? "Buscar por insumo, impressora, responsável ou observação…"
            : "Buscar por insumo, responsável ou observação…"
        }
        activeCount={
          [kindFilter, areaFilter, supplyFilter, printerFilter, printerNameFilter].filter(Boolean)
            .length
        }
        clearHref={config.movementsPath}
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "data", label: "Data da movimentação" },
              { key: "registro", label: "Registro" },
              { key: "quando", label: "Há" },
              { key: "insumo", label: "Insumo" },
              ...(isAll ? [{ key: "area", label: "Área" }] : []),
              { key: "tipo", label: "Tipo" },
              { key: "situacao", label: "Situação" },
              { key: "qtd", label: "Qtd." },
              ...(isPrinting ? [{ key: "impressora", label: "Impressora" }] : []),
              { key: "setor", label: "Setor" },
              { key: "solicitante", label: "Solicitante" },
              ...(!isPrinting ? [{ key: "equipamento", label: "Equipamento" }] : []),
              { key: "responsavel", label: "Responsável" },
              { key: "observacao", label: "Observação" },
              { key: "acoes", label: "Ações" },
            ]}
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
        {isAll ? (
          <FilterField label="Área" htmlFor="m-area">
            <select id="m-area" name="area" defaultValue={areaFilter} className={inputClass}>
              <option value="">Todas</option>
              <option value="impressao">Impressão</option>
              <option value="informatica">Informática</option>
            </select>
          </FilterField>
        ) : null}
        <FilterField label="Insumo" htmlFor="m-insumo">
          <select id="m-insumo" name="insumo" defaultValue={supplyFilter} className={inputClass}>
            <option value="">Todos</option>
            {supplies.map((supply) => (
              <option key={supply.id} value={supply.id}>
                {supply.name}
                {isAll ? ` · ${areaName(supply.area)}` : ""}
              </option>
            ))}
          </select>
        </FilterField>
        {isPrinting || isAll ? (
          <FilterField label="Impressora" htmlFor="m-impressora">
            <select id="m-impressora" name="impressora" defaultValue={printerFilter} className={inputClass}>
              <option value="">Todas</option>
              {printers.map((printer) => (
                <option key={printer.id} value={printer.id}>{printer.name}</option>
              ))}
            </select>
          </FilterField>
        ) : null}
      </ListToolbar>

      <SectionPanel
        active={SUPPLIES_MOVEMENTS_PATH}
        items={supplySectionItems}
        variant="tabs"
        right={
          supplies.length ? (
            <ModalForm
              label="Novo"
              title="Nova movimentação"
              description={
                isAll
                  ? "Registre uma entrada ou saída de um insumo de impressão ou de informática."
                  : `Registre uma entrada ou saída de insumo de ${config.noun}.`
              }
              variant="primary"
            >
              {movementForm}
            </ModalForm>
          ) : null
        }
      />

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Histórico de movimentações"
          hint="Entradas e saídas com responsável, destino e observações."
          count={`${filteredMovements.length} ${
            filteredMovements.length === 1 ? "movimentação" : "movimentações"
          }${filteredMovements.length > movements.length ? " · exibindo as 200 mais recentes" : ""}`}
        />
        {movements.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="data" className="px-5 py-3">Data da movimentação</th>
                  <th data-column="registro" className="px-3 py-3">Registro</th>
                  <th data-column="quando" className="px-3 py-3">Há</th>
                  <th data-column="insumo" className="px-3 py-3">Insumo</th>
                  {isAll ? (
                    <th data-column="area" className="px-3 py-3">Área</th>
                  ) : null}
                  <th data-column="tipo" className="px-3 py-3">Tipo</th>
                  <th data-column="situacao" className="px-3 py-3">Situação</th>
                  <th data-column="qtd" className="px-3 py-3">Qtd.</th>
                  {isPrinting ? (
                    <th data-column="impressora" className="px-3 py-3">Impressora</th>
                  ) : null}
                  <th data-column="setor" className="px-3 py-3">Setor</th>
                  <th data-column="solicitante" className="px-3 py-3">Solicitante</th>
                  {!isPrinting ? (
                    <th data-column="equipamento" className="px-3 py-3">Equipamento</th>
                  ) : null}
                  <th data-column="responsavel" className="px-3 py-3">Responsável</th>
                  <th data-column="observacao" className="px-3 py-3">Observação</th>
                  <th data-column="acoes" className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((movement) => (
                  <tr key={movement.id} className="align-middle hover:bg-slate-50">
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="data" className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                      {formatDateOnly(movement.moved_at ?? movement.created_at)}
                    </td>
                    <td data-column="registro" className="whitespace-nowrap px-3 py-3 text-xs text-slate-400">
                      {formatDateTime(movement.created_at)}
                    </td>
                    <td data-column="quando" className="whitespace-nowrap px-3 py-3 text-xs text-slate-400">
                      {formatRelative(movement.created_at)}
                    </td>
                    <td data-column="insumo" className="px-3 py-3 text-slate-700">{movement.supply_name}</td>
                    {isAll ? (
                      <td data-column="area" className="px-3 py-3 text-xs text-slate-600">
                        {areaName(movement.area)}
                      </td>
                    ) : null}
                    <td data-column="tipo" className="px-3 py-3 text-center">
                      <span
                        className={`inline-flex h-7 min-w-24 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                          movement.kind === "entrada"
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-indigo-50 text-indigo-700 ring-indigo-200"
                        }`}
                      >
                        {MOVEMENT_KINDS.find((kind) => kind.value === movement.kind)?.label ??
                          movement.kind}
                      </span>
                    </td>
                    <td data-column="situacao" className="px-3 py-3 text-xs">
                      {movement.reversal_of_id ? (
                        <span className="font-medium text-amber-700">Ajuste de desfazer</span>
                      ) : movement.reversed_at ? (
                        <span className="font-medium text-slate-500">Desfeita</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td data-column="qtd" className="px-3 py-3 text-center">
                      <span className="inline-flex h-7 min-w-24 items-center justify-center whitespace-nowrap rounded-lg bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                        {movement.quantity} {supplyUnitLabel(movement.unit).toLowerCase()}
                      </span>
                    </td>
                    {isPrinting ? (
                      <td data-column="impressora" className="px-3 py-3 text-slate-600">
                        {movement.printer_name ?? "—"}
                      </td>
                    ) : null}
                    <td data-column="setor" className="px-3 py-3 text-slate-600">
                      {movement.sector_name ?? "—"}
                    </td>
                    <td data-column="solicitante" className="px-3 py-3 text-slate-600">
                      {movement.requester_name ?? "—"}
                    </td>
                    {!isPrinting ? (
                      <td data-column="equipamento" className="px-3 py-3 text-slate-600">
                        {movement.equipment_name ?? "—"}
                      </td>
                    ) : null}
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
                            fields={{
                              movement_id: movement.id,
                              return_to: "movimentacoes",
                              area: movement.area,
                            }}
                            label="Desfazer"
                            icon="voltar"
                            tone="primary"
                            title="Desfazer movimentação"
                            description={`${movement.supply_name} · ${movement.quantity} ${supplyUnitLabel(movement.unit).toLowerCase()}`}
                            warning={`Será criado um lançamento inverso de ${
                              movement.kind === "entrada" ? "saída" : "entrada"
                            } com a mesma quantidade. O registro original e todo o histórico serão mantidos.`}
                            confirmLabel="Desfazer movimentação"
                            iconOnly
                            triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 shadow-sm transition hover:border-amber-300 hover:bg-amber-100"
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
