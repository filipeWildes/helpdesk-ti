import Link from "next/link";
import {
  createSupplyAction,
  createSupplyMovementAction,
  deleteSupplyAction,
  previewEmailAction,
  updateSupplyAction,
} from "@/lib/actions";
import { requireStaff } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import {
  getPrintingOverview,
  listBranches,
  listEquipment,
  listFormFields,
  listPrinters,
  listPrintSupplies,
  listSectors,
  listSupplyMovements,
  listUsers,
  supplyFieldValues,
} from "@/lib/queries";
import { listEmailTypes } from "@/lib/email";
import { supplyAreaConfig } from "@/lib/supply-area";
import { stockBadgeClass } from "@/lib/stock-tone";
import { SectionPanel, supplySectionItems } from "@/components/section-panel";
import { SupplyFormFields } from "@/components/supply-form-fields";
import { EmailPurchaseForm } from "@/components/email/request-form";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ItMovementFields } from "@/components/it-movement-fields";
import { PaperMovementFields } from "@/components/paper-movement-fields";
import { ConfirmAction } from "@/components/confirm-action";
import {
  Card,
  ListHeader,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { EntityPhoto } from "@/components/images";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import {
  MOVEMENT_KINDS,
  formatDateOnly,
  formatDateTime,
  printerKindLabel,
  supplyCategoriesFor,
  supplyCategoryLabel,
  supplyUnitLabel,
  todayDateValue,
  type PrintSupplyRow,
  type SupplyArea,
  type SupplyMovementRow,
} from "@/lib/types";

const ERROR_MESSAGES: Record<string, string> = {
  dados: "Confira os campos: nome com pelo menos 2 caracteres, categoria/unidade válidas e quantidade inteira maior que zero.",
  campos: "Preencha os campos obrigatórios do formulário de insumos.",
  duplicado: "Já existe um insumo com esse nome.",
  movimentacoes: "Este insumo já tem movimentações e não pode ser excluído.",
  estoque: "Saldo insuficiente para registrar essa saída.",
  permissao: "Este insumo pertence a uma filial que não está sob sua responsabilidade.",
  tipo: "O modelo de e-mail não foi encontrado. Atualize a página e tente novamente.",
  itens: "Marque ao menos um insumo da lista para montar a requisição de compra.",
};

const OK_MESSAGES: Record<string, string> = {
  insumo: "Insumo salvo.",
  excluido: "Registro excluído.",
  movimentacao: "Movimentação registrada.",
};

/** Histórico de entradas e saídas de um insumo, exibido no modal da lista. */
function SupplyMovementHistory({
  supply,
  movements,
}: {
  supply: PrintSupplyRow;
  movements: SupplyMovementRow[];
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span className="font-semibold text-slate-900">
          Saldo atual: {supply.stock} {supplyUnitLabel(supply.unit).toLowerCase()}
        </span>
        <span>Mínimo: {supply.min_stock}</span>
        <span>Saídas 30d: {supply.used_30d}</span>
      </div>

      {movements.length ? (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {movements.map((movement) => (
            <li key={movement.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2">
              <span
                className={`inline-flex h-7 min-w-20 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                  movement.kind === "entrada"
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-indigo-50 text-indigo-700 ring-indigo-200"
                }`}
              >
                {MOVEMENT_KINDS.find((kind) => kind.value === movement.kind)?.label ??
                  movement.kind}
              </span>
              <span className="shrink-0 text-sm font-semibold text-slate-800">
                {movement.quantity} {supplyUnitLabel(movement.unit).toLowerCase()}
              </span>
              <span className="ml-auto shrink-0 text-right text-[11px] text-slate-500">
                Mov. {formatDateOnly(movement.moved_at ?? movement.created_at)}
                <span className="block text-[11px] text-slate-400">
                  Registro {formatDateTime(movement.created_at)}
                </span>
              </span>
              <p className="w-full text-xs text-slate-500">
                {[
                  movement.requester_name
                    ? `Solicitado por ${movement.requester_name}${
                        movement.sector_name ? ` · ${movement.sector_name}` : ""
                      }`
                    : movement.sector_name
                      ? `Setor ${movement.sector_name}`
                      : null,
                  movement.equipment_name ? `Equipamento ${movement.equipment_name}` : null,
                  movement.printer_name,
                  movement.actor_name,
                  movement.notes || null,
                  movement.reversal_of_id
                    ? "ajuste de desfazer"
                    : movement.reversed_at
                      ? "desfeita"
                      : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Sem detalhes adicionais."}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
          Nenhuma movimentação registrada para este insumo.
        </p>
      )}

      <div className="flex justify-end pt-1">
        <ModalCancel />
      </div>
    </div>
  );
}

/** Lista de insumos de uma área (impressão ou informática). */
export async function SupplyListView({
  area,
  params,
}: {
  area: SupplyArea;
  params: Record<string, string | string[] | undefined>;
}) {
  const user = await requireStaff();
  const config = supplyAreaConfig(area);
  const categories = supplyCategoriesFor(area);
  // Técnico: só os insumos das filiais pelas quais responde.
  const scope = branchScope(user);
  const options = { area, ...(scope ? { branchIds: scope } : {}) };
  const overview = getPrintingOverview(options);
  const allSupplies = listPrintSupplies(options);
  const printers =
    area === "impressao"
      ? listPrinters(options).filter((printer) => printer.active === 1)
      : [];
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const categoryFilter = typeof params.categoria === "string" ? params.categoria : "";
  const stockFilter = typeof params.estoque === "string" ? params.estoque : "";
  const supplies = allSupplies.filter((supply) => {
    const matchesQ =
      !q ||
      [supply.name, supply.model, supply.notes, supplyCategoryLabel(supply.category)]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesCategory =
      !categoryFilter ||
      supply.category === categoryFilter ||
      supplyCategoryLabel(supply.category) === categoryFilter;
    const matchesStock =
      !stockFilter ||
      (stockFilter === "baixo" ? supply.stock <= supply.min_stock : stockFilter === "zerado" ? supply.stock <= 0 : supply.stock > supply.min_stock);
    return matchesQ && matchesCategory && matchesStock;
  });
  const fields = listFormFields(true, "insumo");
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
  const equipments =
    area === "informatica"
      ? listEquipment(scope ? { branchIds: scope } : {})
          .filter((item) => item.category !== "impressora" && item.status !== "descartado")
          .map((item) => ({
            id: item.id,
            name: item.name,
            detail: [item.branch_name, item.sector_name].filter(Boolean).join(" · ") || undefined,
          }))
      : [];
  const branches = scope
    ? listBranches().filter((branch) => scope.includes(branch.id))
    : listBranches();
  // Histórico completo agrupado por insumo, usado no modal de movimentações.
  const movementsBySupply = new Map<number, SupplyMovementRow[]>();
  for (const movement of listSupplyMovements({ limit: 100000, ...options })) {
    const own = movementsBySupply.get(movement.supply_id) ?? [];
    own.push(movement);
    movementsBySupply.set(movement.supply_id, own);
  }

  const error = typeof params.erro === "string" ? params.erro : null;
  const ok = typeof params.ok === "string" ? params.ok : null;
  // Requisição de compra: o botão habilita as caixas de marcação da lista e os
  // itens marcados abrem o modal de compra, com a quantidade ajustável.
  const canRequestPurchase = user.role === "admin";
  const purchaseMode = canRequestPurchase && params.compra === "1";
  const purchaseSelectedIds = (
    Array.isArray(params.item) ? params.item : params.item ? [params.item] : []
  )
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);
  const purchaseSupplies = purchaseMode
    ? allSupplies.filter((supply) => purchaseSelectedIds.includes(supply.id))
    : [];
  const emailTypes = canRequestPurchase ? listEmailTypes() : [];
  // O modal de compra não oferece o seletor de tipo: usa o modelo de compra (ou o primeiro).
  const purchaseType =
    emailTypes.find((type) => /compra/i.test(`${type.slug} ${type.label}`)) ?? emailTypes[0];
  const editingId = Number(params.editar ?? 0) || null;
  const editing = editingId ? supplies.find((supply) => supply.id === editingId) : undefined;
  const editingValues = editing ? supplyFieldValues(editing.id) : {};

  const newSupplyForm = (
    <form action={createSupplyAction} className="space-y-3">
      <SupplyFormFields fields={fields} values={{}} branches={branches} area={area} />
      <div className="flex justify-end gap-2 pt-1">
        <ModalCancel />
        <button type="submit" className={buttonPrimary}>
          <Icon name="check" className="h-4 w-4" />
          Cadastrar insumo
        </button>
      </div>
    </form>
  );

  const movementForm = (supply: (typeof allSupplies)[number]) => (
    <form action={createSupplyMovementAction} className="space-y-3">
      <input type="hidden" name="return_to" value="insumos" />
      <input type="hidden" name="area" value={area} />
      <input type="hidden" name="supply_id" value={supply.id} />
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
        <span className="font-semibold text-slate-900">{supply.name}</span>
        <span className="block text-xs text-slate-500">
          Saldo atual: {supply.stock} {supplyUnitLabel(supply.unit).toLowerCase()} · mínimo{" "}
          {supply.min_stock}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="supply-movement-kind">
            Tipo
          </label>
          <select
            id="supply-movement-kind"
            name="kind"
            defaultValue="saida"
            className={inputClass}
          >
            {MOVEMENT_KINDS.map((kind) => (
              <option key={kind.value} value={kind.value}>
                {kind.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="supply-movement-quantity">
            Quantidade
          </label>
          <input
            id="supply-movement-quantity"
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
      {supply.category === "papel" ? (
        <PaperMovementFields
          sectors={sectors}
          users={requesters}
          defaultDate={todayDateValue()}
          idPrefix={`paper-${supply.id}`}
        />
      ) : null}
      {area === "informatica" ? (
        <ItMovementFields
          sectors={sectors}
          users={requesters}
          equipments={equipments}
          idPrefix={`it-${supply.id}`}
        />
      ) : null}
      {area === "impressao" ? (
        <div>
          <label className={labelClass} htmlFor="supply-movement-printer">
            Impressora (opcional)
          </label>
          <select
            id="supply-movement-printer"
            name="printer_id"
            defaultValue=""
            className={inputClass}
          >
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
        <label className={labelClass} htmlFor="supply-movement-notes">
          Observações
        </label>
        <input
          id="supply-movement-notes"
          name="notes"
          placeholder={
            area === "impressao"
              ? "Ex.: reposição de compra ou troca em impressora"
              : "Ex.: reposição de compra ou troca de periférico"
          }
          className={inputClass}
        />
      </div>
      <p className="text-xs text-slate-500">
        A movimentação fica registrada no histórico e o saldo é recalculado pelo livro de
        entradas e saídas.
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

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Lista de insumos"
        subtitle={
          area === "impressao"
            ? "Cadastro, saldo e alertas dos toners, tintas, etiquetas e ribbons."
            : "Cadastro, saldo e alertas dos mouses, teclados, cabos e peças de informática."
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
        placeholder="Buscar por nome, modelo, categoria ou observação…"
        activeCount={[categoryFilter, stockFilter].filter(Boolean).length}
        clearHref={config.listPath}
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "imagem", label: "Imagem" },
              { key: "insumo", label: "Insumo" },
              ...(area === "informatica" ? [{ key: "modelo", label: "Modelo" }] : []),
              { key: "unidade", label: "Unidade" },
              { key: "observacao", label: "Observação" },
              { key: "filial", label: "Filial" },
              { key: "categoria", label: "Categoria" },
              { key: "saldo", label: "Saldo" },
              { key: "minimo", label: "Mínimo" },
              { key: "saidas", label: "Saídas 30d" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Categoria" htmlFor="s-categoria">
          <select id="s-categoria" name="categoria" defaultValue={categoryFilter} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">Todas</option>
            {categories.map((category) => (
              <option key={category.value} value={category.value}>{category.label}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Estoque" htmlFor="s-estoque">
          <select id="s-estoque" name="estoque" defaultValue={stockFilter} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">Todos</option>
            <option value="baixo">Abaixo do mínimo</option>
            <option value="zerado">Sem saldo</option>
            <option value="ok">Acima do mínimo</option>
          </select>
        </FilterField>
      </ListToolbar>

      <SectionPanel
        active={area === "impressao" ? "/admin/impressao/lista" : "/admin/informatica/lista"}
        items={supplySectionItems}
        variant="tabs"
        rightDivider
        right={
          <>
            {canRequestPurchase ? (
              purchaseMode ? (
                <Link href={config.listPath} className={buttonSecondary}>
                  <Icon name="fechar" className="h-4 w-4" />
                  Sair da seleção
                </Link>
              ) : (
                <Link href={`${config.listPath}?compra=1`} className={buttonSecondary}>
                  <Icon name="email" className="h-4 w-4" />
                  Requisição de compra
                </Link>
              )
            ) : null}
            <ModalForm
              label="Novo"
              title="Novo insumo"
              description="Cadastre o modelo do insumo e o estoque mínimo para receber alertas."
              defaultOpen={params.modal === "novo"}
              variant="primary"
            >
              {newSupplyForm}
            </ModalForm>
          </>
        }
      />

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Insumos cadastrados"
          hint="Saldo, mínimo e saídas dos últimos 30 dias de cada item."
          count={`${supplies.length} de ${allSupplies.length}`}
        />
        {supplies.length ? (
          <form method="get" action={config.listPath} className="flex min-h-0 flex-1 flex-col">
          {purchaseMode ? <input type="hidden" name="compra" value="1" /> : null}
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  {purchaseMode ? (
                    <th data-column="selecao" data-sort="none" className="w-10 px-2 py-3 text-center">
                      Sel.
                    </th>
                  ) : null}
                  <th data-column="imagem" data-sort="none" className="px-3 py-3">Imagem</th>
                  <th data-column="insumo" className="px-5 py-3">Insumo</th>
                  {area === "informatica" ? (
                    <th data-column="modelo" className="px-3 py-3">Modelo</th>
                  ) : null}
                  <th data-column="unidade" className="px-3 py-3">Unidade</th>
                  <th data-column="observacao" className="px-3 py-3">Observação</th>
                  <th data-column="filial" className="px-3 py-3">Filial</th>
                  <th data-column="categoria" className="px-3 py-3">Categoria</th>
                  <th data-column="saldo" className="px-3 py-3">Saldo</th>
                  <th data-column="minimo" className="px-3 py-3">Mínimo</th>
                  <th data-column="saidas" className="px-3 py-3">Saídas 30d</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supplies.map((supply) => (
                  <tr
                    key={supply.id}
                    data-edit-row
                    className="cursor-pointer align-middle hover:bg-slate-50"
                  >
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-2 text-center text-xs text-slate-500 tabular-nums"
                    />
                    {purchaseMode ? (
                      <td data-column="selecao" className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          name="item"
                          value={supply.id}
                          defaultChecked={purchaseSelectedIds.includes(supply.id)}
                          aria-label={`Selecionar ${supply.name}`}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                      </td>
                    ) : null}
                    <td data-column="imagem" className="px-3 py-2">
                      <EntityPhoto path={supply.photo_path} alt={supply.name} size="md" />
                    </td>
                    <td data-column="insumo" className="px-5 py-2">
                      <p className="min-w-0 truncate font-medium text-slate-800">{supply.name}</p>
                    </td>
                    {area === "informatica" ? (
                      <td data-column="modelo" className="px-3 py-2 text-slate-600">
                        {supply.model || "—"}
                      </td>
                    ) : null}
                    <td data-column="unidade" className="px-3 py-2 text-slate-600">
                      {supplyUnitLabel(supply.unit)}
                    </td>
                    <td data-column="observacao" className="max-w-[16rem] px-3 py-2 text-xs text-slate-600">
                      {supply.notes ? (
                        <span className="block truncate" title={supply.notes}>
                          {supply.notes}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td data-column="filial" className="px-3 py-2 text-slate-600">
                      {supply.branch_name ?? "—"}
                    </td>
                    <td data-column="categoria" className="px-3 py-2 text-slate-600">
                      {supplyCategoryLabel(supply.category)}
                    </td>
                    <td data-column="saldo" className="px-3 py-2 text-center">
                      <span
                        className={`inline-flex h-7 min-w-24 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${stockBadgeClass(
                          supply.stock,
                          supply.min_stock,
                        )}`}
                      >
                        {supply.stock} {supplyUnitLabel(supply.unit).toLowerCase()}
                      </span>
                    </td>
                    <td data-column="minimo" className="px-3 py-2 text-slate-600">{supply.min_stock}</td>
                    <td data-column="saidas" className="px-3 py-2 text-slate-600">{supply.used_30d}</td>
                    <td data-column="acoes" className="px-5 py-2">
                      <div className="flex flex-row flex-nowrap items-center gap-1.5">
                        <ModalForm
                          label="Movimentar"
                          title="Movimentação de estoque"
                          description={supply.name}
                          icon="filas"
                          variant="link"
                          iconOnly
                          triggerAttrs={{ "data-edit-trigger": "" }}
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100"
                        >
                          {movementForm(supply)}
                        </ModalForm>
                        <ModalForm
                          label="Ver movimentações"
                          title="Movimentações do insumo"
                          description={`${supply.name} · ${supplyUnitLabel(supply.unit).toLowerCase()}`}
                          icon="relogio"
                          variant="link"
                          iconOnly
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-violet-200 bg-violet-50 text-violet-700 shadow-sm transition hover:border-violet-300 hover:bg-violet-100"
                        >
                          <SupplyMovementHistory
                            supply={supply}
                            movements={movementsBySupply.get(supply.id) ?? []}
                          />
                        </ModalForm>
                        <ModalForm
                          label="Editar"
                          title="Editar insumo"
                          description={supply.name}
                          icon="editar"
                          variant="link"
                          iconOnly
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <form action={updateSupplyAction} className="space-y-3">
                            <input type="hidden" name="supply_id" value={supply.id} />
                            <SupplyFormFields
                              fields={fields}
                              supply={supply}
                              values={supplyFieldValues(supply.id)}
                              branches={branches}
                              area={area}
                            />
                            <div className="flex justify-end gap-2 pt-1">
                              <ModalCancel />
                              <button type="submit" className={buttonPrimary}>
                                <Icon name="check" className="h-4 w-4" />
                                Salvar alterações
                              </button>
                            </div>
                          </form>
                        </ModalForm>
                        <ConfirmAction
                          action={deleteSupplyAction}
                          fields={{ supply_id: supply.id }}
                          title="Excluir insumo"
                          description={supply.name}
                          warning="Insumos com movimentações registradas não podem ser excluídos. Nesse caso, o histórico precisa ser preservado."
                          iconOnly
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {purchaseMode ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <p className="text-xs text-slate-600">
                Marque os insumos da compra e confirme para abrir a requisição com a lista fixa.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Link href={config.listPath} className={buttonSecondary}>
                  Cancelar
                </Link>
                <button type="submit" className={buttonPrimary}>
                  <Icon name="email" className="h-4 w-4" />
                  Confirmar requisição
                </button>
              </div>
            </div>
          ) : null}
          </form>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-700">Nenhum insumo cadastrado</p>
            <p className="mt-1 text-sm text-slate-500">
              Cadastre os insumos de {config.noun} pelo botão{" "}
              <span className="font-medium">+ Novo</span>.
            </p>
          </div>
        )}
      </Card>

      {purchaseMode && purchaseType && purchaseSupplies.length ? (
        <ModalForm
          label="Requisição de compra"
          title="Requisição de compra"
          description="Os itens marcados na lista já estão fixos; ajuste a quantidade, o prazo e os anexos."
          icon="email"
          size="lg"
          defaultOpen
          hideTrigger
          keepOpenOnSubmit
        >
          <EmailPurchaseForm
            action={previewEmailAction}
            typeSlug={purchaseType.slug}
            typeLabel={purchaseType.label}
            items={purchaseSupplies.map((supply) => ({
              id: supply.id,
              name: supply.name,
              model: supply.model ?? "",
              categoryLabel: supplyCategoryLabel(supply.category),
              unitLabel: supplyUnitLabel(supply.unit),
              stock: supply.stock,
              minStock: supply.min_stock,
            }))}
          />
        </ModalForm>
      ) : null}

      {editing ? (
        <ModalForm
          label="Editar insumo"
          title="Editar insumo"
          description={editing.name}
          defaultOpen
          hideTrigger
        >
          <form action={updateSupplyAction} className="space-y-3">
            <input type="hidden" name="supply_id" value={editing.id} />
            <SupplyFormFields
              fields={fields}
              supply={editing}
              values={editingValues}
              branches={branches}
              area={area}
            />
            <div className="flex justify-end gap-2 pt-1">
              <ModalCancel />
              <button type="submit" className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar alterações
              </button>
            </div>
          </form>
        </ModalForm>
      ) : null}
    </div>
  );
}
