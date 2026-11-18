import Link from "next/link";
import {
  createSupplyAction,
  createSupplyMovementAction,
  deleteSupplyAction,
  updateSupplyAction,
} from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import {
  getPrintingOverview,
  listFormFields,
  listPrinters,
  listPrintSupplies,
  supplyFieldValues,
} from "@/lib/queries";
import { SupplyFormFields } from "@/components/supply-form-fields";
import { ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import {
  AlertBanner,
  Card,
  PageHeader,
  buttonPrimary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { isAlertDismissed } from "@/lib/alert-dismissal";
import { EntityPhoto } from "@/components/images";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import {
  MOVEMENT_KINDS,
  SUPPLY_CATEGORIES,
  printerKindLabel,
  supplyCategoryLabel,
  supplyUnitLabel,
} from "@/lib/types";

const ERROR_MESSAGES: Record<string, string> = {
  dados: "Confira os campos: nome com pelo menos 2 caracteres, categoria/unidade válidas e quantidade inteira maior que zero.",
  campos: "Preencha os campos obrigatórios do formulário de insumos.",
  duplicado: "Já existe um insumo com esse nome.",
  movimentacoes: "Este insumo já tem movimentações e não pode ser excluído.",
  estoque: "Saldo insuficiente para registrar essa saída.",
};

const OK_MESSAGES: Record<string, string> = {
  insumo: "Insumo salvo.",
  excluido: "Registro excluído.",
  movimentacao: "Movimentação registrada.",
};

function stockTone(stock: number, minStock: number): string {
  if (stock <= 0) return "bg-rose-50 text-rose-700 ring-rose-200";
  if (stock <= minStock) return "bg-amber-50 text-amber-700 ring-amber-200";
  return "bg-emerald-50 text-emerald-700 ring-emerald-200";
}

export default async function SupplyListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;
  const overview = getPrintingOverview();
  const allSupplies = listPrintSupplies();
  const printers = listPrinters().filter((printer) => printer.active === 1);
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const categoryFilter = typeof params.categoria === "string" ? params.categoria : "";
  const stockFilter = typeof params.estoque === "string" ? params.estoque : "";
  const supplies = allSupplies.filter((supply) => {
    const matchesQ =
      !q ||
      [supply.name, supply.notes, supplyCategoryLabel(supply.category)]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesCategory = !categoryFilter || supply.category === categoryFilter;
    const matchesStock =
      !stockFilter ||
      (stockFilter === "baixo" ? supply.stock <= supply.min_stock : stockFilter === "zerado" ? supply.stock <= 0 : supply.stock > supply.min_stock);
    return matchesQ && matchesCategory && matchesStock;
  });
  const fields = listFormFields(true, "insumo");

  const error = typeof params.erro === "string" ? params.erro : null;
  const ok = typeof params.ok === "string" ? params.ok : null;
  const editingId = Number(params.editar ?? 0) || null;
  const editing = editingId ? supplies.find((supply) => supply.id === editingId) : undefined;
  const editingValues = editing ? supplyFieldValues(editing.id) : {};

  const newSupplyForm = (
    <form action={createSupplyAction} className="space-y-3">
      <SupplyFormFields fields={fields} values={{}} />
      <div className="flex justify-end pt-1">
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
      <input type="hidden" name="supply_id" value={supply.id} />
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
        <span className="font-semibold text-slate-900">{supply.name}</span>
        <span className="block text-xs text-slate-500">
          Saldo atual: {supply.stock} {supplyUnitLabel(supply.unit).toLowerCase()} · mínimo {" "}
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
      <div>
        <label className={labelClass} htmlFor="supply-movement-notes">
          Observações
        </label>
        <input
          id="supply-movement-notes"
          name="notes"
          placeholder="Ex.: reposição de compra ou troca em impressora"
          className={inputClass}
        />
      </div>
      <p className="text-xs text-slate-500">
        A movimentação fica registrada no histórico e o saldo é recalculado pelo livro de
        entradas e saídas.
      </p>
      <div className="flex justify-end pt-1">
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
        subtitle="Cadastro, saldo e alertas dos toners, tintas, etiquetas e ribbons."
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ModalForm
              label="Novo insumo"
              title="Novo insumo"
              description="Cadastre o modelo do insumo e o estoque mínimo para receber alertas."
              defaultOpen={params.modal === "novo"}
              variant="primary"
            >
              {newSupplyForm}
            </ModalForm>
          </div>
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

      {overview.lowStock.length && !(await isAlertDismissed("low-stock")) ? (
        <AlertBanner
          tone="warning"
          icon="alerta"
          title={`Reposição necessária · ${overview.lowStock.length} ${
            overview.lowStock.length === 1 ? "insumo" : "insumos"
          } abaixo do mínimo`}
          description={overview.lowStock
            .map(
              (supply) =>
                `${supply.name} (saldo ${supply.stock}, mínimo ${supply.min_stock})`,
            )
            .join(" · ")}
          className="mb-5"
          dismissKey="low-stock"
          action={
            <Link
              href="/admin/impressao/lista?estoque=baixo"
              className="rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-red-700 shadow-sm hover:bg-red-50"
            >
              Ver itens abaixo do mínimo
            </Link>
          }
        />
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome, categoria ou observação…"
        activeCount={[categoryFilter, stockFilter].filter(Boolean).length}
        clearHref="/admin/impressao/lista"
        right={
          <ColumnPicker
            columns={[
              { key: "insumo", label: "Insumo" },
              { key: "categoria", label: "Categoria" },
              { key: "saldo", label: "Saldo" },
              { key: "minimo", label: "Mínimo" },
              { key: "saidas", label: "Saídas 30d" },
              { key: "acoes", label: "Ações" },
            ]}
            storageKey="insumos"
          />
        }
      >
        <FilterField label="Categoria" htmlFor="s-categoria">
          <select id="s-categoria" name="categoria" defaultValue={categoryFilter} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">Todas</option>
            {SUPPLY_CATEGORIES.map((category) => (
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

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Estoque de insumos</h2>
            <p className="text-xs text-slate-500">
              Saldo calculado pelas entradas e saídas registradas.
            </p>
          </div>
          <Link
            href="/admin/impressao/movimentacoes"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Ver movimentações
          </Link>
        </div>
        {supplies.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="insumo" className="px-5 py-3">Insumo</th>
                  <th data-column="categoria" className="px-3 py-3">Categoria</th>
                  <th data-column="saldo" className="px-3 py-3">Saldo</th>
                  <th data-column="minimo" className="px-3 py-3">Mínimo</th>
                  <th data-column="saidas" className="px-3 py-3">Saídas 30d</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supplies.map((supply) => (
                  <tr key={supply.id} className="align-top hover:bg-slate-50">
                    <td data-column="insumo" className="px-5 py-3">
                      <div className="flex items-start gap-3">
                        <EntityPhoto path={supply.photo_path} alt={supply.name} size="md" />
                        <div className="min-w-0">
                      <p className="font-medium text-slate-800">{supply.name}</p>
                      <p className="text-xs text-slate-500">
                        {supplyUnitLabel(supply.unit)}
                        {supply.notes ? ` · ${supply.notes}` : ""}
                      </p>
                        </div>
                      </div>
                    </td>
                    <td data-column="categoria" className="px-3 py-3 text-slate-600">
                      {supplyCategoryLabel(supply.category)}
                    </td>
                    <td data-column="saldo" className="px-3 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${stockTone(
                          supply.stock,
                          supply.min_stock,
                        )}`}
                      >
                        {supply.stock} {supplyUnitLabel(supply.unit).toLowerCase()}
                      </span>
                    </td>
                    <td data-column="minimo" className="px-3 py-3 text-slate-600">{supply.min_stock}</td>
                    <td data-column="saidas" className="px-3 py-3 text-slate-600">{supply.used_30d}</td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-col items-start gap-2">
                        <ModalForm
                          label="Movimentar"
                          title="Movimentação de estoque"
                          description={supply.name}
                          icon="filas"
                          variant="link"
                        >
                          {movementForm(supply)}
                        </ModalForm>
                        <ModalForm
                          label="Editar"
                          title="Editar insumo"
                          description={supply.name}
                          icon="editar"
                          variant="link"
                        >
                          <form action={updateSupplyAction} className="space-y-3">
                            <input type="hidden" name="supply_id" value={supply.id} />
                            <SupplyFormFields
                              fields={fields}
                              supply={supply}
                              values={supplyFieldValues(supply.id)}
                            />
                            <div className="flex justify-end pt-1">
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
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-700">Nenhum insumo cadastrado</p>
            <p className="mt-1 text-sm text-slate-500">
              Cadastre toners, tintas, etiquetas e ribbons pelo botão{" "}
              <span className="font-medium">Novo insumo</span>.
            </p>
          </div>
        )}
      </Card>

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
            <SupplyFormFields fields={fields} supply={editing} values={editingValues} />
            <div className="flex justify-end pt-1">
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
