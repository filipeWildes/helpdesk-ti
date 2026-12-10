import {
  createEquipmentAction,
  deleteEquipmentAction,
  updateEquipmentAction,
} from "@/lib/actions";
import {
  equipmentFieldValues,
  listBranches,
  listEquipmentByCategory,
  listFormFields,
  listSectors,
  listUsers,
} from "@/lib/queries";
import { SectionPanel, equipmentSectionItems } from "@/components/section-panel";
import { EquipmentFormFields } from "@/components/equipment-form-fields";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import {
  Card,
  ListHeader,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { EntityPhoto } from "@/components/images";
import { BrandLogo } from "@/components/brand-logo";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { inputClass } from "@/components/ui";
import {
  EQUIPMENT_STATUSES,
  equipmentCategoryMeta,
  equipmentStatusLabel,
  equipmentTypeLabel,
  formatDateTime,
  type BranchRow,
  type EquipmentCategory,
  type EquipmentRow,
  type FormFieldRow,
  type SectorRow,
  type UserRow,
} from "@/lib/types";

const statusStyles: Record<string, string> = {
  em_uso: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  livre: "bg-sky-50 text-sky-700 ring-sky-200",
  manutencao: "bg-amber-50 text-amber-700 ring-amber-200",
  defeito: "bg-rose-50 text-rose-700 ring-rose-200",
  descartado: "bg-slate-100 text-slate-500 ring-slate-200",
};

const errorMessages: Record<string, string> = {
  dados: "Informe o nome do equipamento com pelo menos 2 caracteres.",
  campos: "Preencha os campos obrigatórios do formulário de equipamentos.",
  em_uso:
    "Este equipamento já está vinculado a chamados ou movimentações. Altere a situação para “Descartado” em vez de excluir.",
  permissao:
    "Este equipamento pertence a uma filial que não está sob sua responsabilidade. Fale com o administrador.",
};

/** "8" → "8 GB"; valores que já trazem a unidade ficam como estão. */
function sizeLabel(value: string): string {
  const text = value.trim();
  if (!text) return "";
  return /^\d+([.,]\d+)?$/.test(text) ? `${text} GB` : text;
}

/**
 * Tipo de memória com o prefixo DDR sempre visível: "3" → "DDR 3", "DDR3" → "DDR3".
 * O campo guarda tanto a geração digitada sozinha quanto o tipo completo.
 */
function ramTypeLabel(type: string): string {
  const text = type.trim();
  if (!text) return "";
  return /^ddr/i.test(text) ? text : `DDR ${text}`;
}

/** RAM: "8" + "3" → "8 GB DDR 3". */
function ramLabel(ram: string, type = ""): string {
  const size = sizeLabel(ram);
  const kind = ramTypeLabel(type);
  if (!kind) return size || "—";
  // A quantidade pode já trazer o tipo ("8 GB DDR3"): nesse caso não repete o DDR.
  if (/ddr/i.test(size)) return size;
  return [size, kind].filter(Boolean).join(" ");
}

/** Armazenamento: "SSD" + "120" → "SSD 120 GB". */
function storageLabel(type: string, gb: string): string {
  return [type.trim(), sizeLabel(gb)].filter(Boolean).join(" ") || "—";
}

function EquipmentForm({
  category,
  equipment,
  fields,
  values,
  users,
  sectors,
  branches,
}: {
  category: EquipmentCategory;
  equipment?: EquipmentRow;
  fields: FormFieldRow[];
  values: Record<number, string>;
  users: UserRow[];
  sectors: SectorRow[];
  branches: BranchRow[];
}) {
  return (
    <form
      action={equipment ? updateEquipmentAction : createEquipmentAction}
      className="space-y-3"
    >
      {equipment ? <input type="hidden" name="equipment_id" value={equipment.id} /> : null}
      <input type="hidden" name="category" value={category} />
      <EquipmentFormFields
        category={category}
        fields={fields}
        equipment={equipment}
        values={values}
        users={users}
        sectors={sectors}
        branches={branches}
      />
      <div className="flex justify-end gap-2 pt-1">
        <ModalCancel />
        <button type="submit" className={buttonPrimary}>
          <Icon name="check" className="h-4 w-4" />
          {equipment ? "Salvar alterações" : "Cadastrar"}
        </button>
      </div>
    </form>
  );
}

export function EquipmentCategoryView({
  category,
  error,
  ok,
  editingId,
  createOpen = false,
  filters = {},
  branchIds,
}: {
  category: EquipmentCategory;
  error: string | null;
  ok: string | null;
  editingId: number | null;
  createOpen?: boolean;
  filters?: {
    q?: string;
    status?: string;
    responsavel?: string;
    tipo?: string;
    marca?: string;
  };
  /** Filiais visíveis para o técnico; ausente = todas (administrador). */
  branchIds?: number[];
}) {
  const meta = equipmentCategoryMeta(category)!;
  // Computadores, smartphones e itens avulsos mostram marca (logo) e modelo em colunas separadas.
  const splitBrandModel =
    category === "outro" ||
    category === "monitor" ||
    category === "rede" ||
    category === "smartphone" ||
    category === "computador";
  const displayLabel =
    category === "smartphone"
      ? "Smartphone/Tablet"
      : meta.label.replace(/(^|\/)([a-z])/g, (_, separator, letter) => separator + letter.toUpperCase());
  // As categorias de tipo único têm rótulo próprio no botão de cadastro.
  const createLabel =
    category === "monitor"
      ? "Nova TV/Monitor"
      : category === "rede"
        ? "Novo Equipamento de rede"
        : `Novo ${displayLabel}`;
  // O botão de cadastro mostra apenas “+ Novo”; o título da janela mantém o item.
  const createButtonLabel = "Novo";
  const allEquipments = listEquipmentByCategory(category, branchIds ? { branchIds } : undefined);
  const q = filters.q?.trim().toLowerCase() ?? "";
  const statusFilter = filters.status ?? "";
  const ownerFilter = filters.responsavel ?? "";
  const typeFilter = filters.tipo ?? "";
  const brandFilter = filters.marca ?? "";
  // Marcas cadastradas nesta categoria, para organizar a lista por marca.
  const brands = [...new Set(allEquipments.map((item) => item.brand.trim()).filter(Boolean))].sort(
    (left, right) => left.localeCompare(right, "pt-BR", { sensitivity: "base" }),
  );
  const equipments = allEquipments.filter((item) => {
    const matchesQ =
      !q ||
      [item.name, item.brand, item.model, item.serial, item.asset_tag, item.location, item.user_name]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesStatus = !statusFilter || item.status === statusFilter;
    const matchesOwner =
      !ownerFilter || (ownerFilter === "sem" ? !item.user_id : item.user_id === Number(ownerFilter));
    const matchesType = !typeFilter || item.type === typeFilter;
    const matchesBrand = !brandFilter || item.brand === brandFilter;
    return matchesQ && matchesStatus && matchesOwner && matchesType && matchesBrand;
  });
  const users = listUsers();
  const sectors = listSectors();
  const branches = branchIds
    ? listBranches().filter((branch) => branchIds.includes(branch.id))
    : listBranches();
  const fields = listFormFields(true, "equipamento");
  const editing = editingId ? equipments.find((item) => item.id === editingId) : undefined;
  const editingValues = editing ? equipmentFieldValues(editing.id) : {};

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title={meta.plural}
        subtitle={
          category === "computador"
            ? "Notebooks e desktops com configuração, responsável e situação."
            : category === "smartphone"
              ? "Smartphones e tablets com linha, IMEI, responsável e situação."
              : category === "monitor"
                ? "TVs e monitores com marca, modelo, responsável e situação."
                : category === "rede"
                  ? "Switches, roteadores e access points com responsável e localização."
                  : "Demais equipamentos de TI, com responsável, localização e situação."
        }
      />

      {error ? (
        <div className="alert-inline alert-inline-error">
          {errorMessages[error] ?? "Não foi possível concluir a operação."}
        </div>
      ) : null}
      {ok ? (
        <div className="alert-inline alert-inline-success">
          Equipamento salvo.
        </div>
      ) : null}

      <ListToolbar
        q={filters.q ?? ""}
        placeholder="Buscar por nome, patrimônio, marca ou responsável…"
        activeCount={[statusFilter, ownerFilter, typeFilter, brandFilter].filter(Boolean).length}
        clearHref={meta.path}
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "imagem", label: "Imagem" },
              { key: "item", label: "Equipamento" },
              ...(splitBrandModel
                ? [
                    { key: "marca", label: "Marca" },
                    { key: "modelo", label: "Modelo" },
                  ]
                : [{ key: "modelo", label: "Marca/Modelo" }]),
              { key: "patrimonio", label: "Patrimônio" },
              { key: "tipo", label: "Tipo" },
              ...(category === "smartphone"
                ? [{ key: "telefone", label: "Nº de telefone" }]
                : []),
              ...(category === "computador"
                ? [
                    { key: "processador", label: "Processador" },
                    { key: "ram", label: "RAM" },
                    { key: "armazenamento", label: "Armazenamento" },
                  ]
                : []),
              { key: "serie", label: "Série" },
              { key: "localizacao", label: "Localização" },
              { key: "filial", label: "Filial" },
              { key: "desde", label: "Desde" },
              { key: "responsavel", label: "Responsável" },
              { key: "setor", label: "Setor" },
              { key: "situacao", label: "Situação" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Situação" htmlFor="eq-status">
          <select id="eq-status" name="status" defaultValue={statusFilter} className={inputClass}>
            <option value="">Todas</option>
            {EQUIPMENT_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>{status.label}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Responsável" htmlFor="eq-responsavel">
          <select id="eq-responsavel" name="responsavel" defaultValue={ownerFilter} className={inputClass}>
            <option value="">Todos</option>
            <option value="sem">Sem responsável</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>{user.name}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Tipo" htmlFor="eq-tipo">
          <select id="eq-tipo" name="tipo" defaultValue={typeFilter} className={inputClass}>
            <option value="">Todos</option>
            {[...new Set(allEquipments.map((item) => item.type))].sort().map((value) => (
              <option key={value} value={value}>{equipmentTypeLabel(value)}</option>
            ))}
          </select>
        </FilterField>
        {brands.length ? (
          <FilterField label="Marca" htmlFor="eq-marca">
            <select id="eq-marca" name="marca" defaultValue={brandFilter} className={inputClass}>
              <option value="">Todas</option>
              {brands.map((brand) => (
                <option key={brand} value={brand}>{brand}</option>
              ))}
            </select>
          </FilterField>
        ) : null}
      </ListToolbar>

      <SectionPanel
        active={meta.path}
        items={equipmentSectionItems}
        variant="tabs"
        rightDivider
        right={
          <ModalForm
            label={createButtonLabel}
            title={createLabel}
            description="Cadastre o item, vincule ao responsável e informe o setor quando houver."
            defaultOpen={createOpen}
            variant="primary"
          >
            <EquipmentForm
              category={category}
              fields={fields}
              values={{}}
              users={users}
              sectors={sectors}
              branches={branches}
            />
          </ModalForm>
        }
      />

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title={meta.plural}
          hint="Inventário com responsável, setor, situação e filial."
          count={`${equipments.length} de ${allEquipments.length}`}
        />
        {equipments.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="imagem" data-sort="none" className="px-3 py-3">Imagem</th>
                  <th data-column="item" className="px-5 py-3">Equipamento</th>
                  {splitBrandModel ? (
                    <>
                      <th data-column="marca" className="w-24 px-3 py-3 text-center">
                        Marca
                      </th>
                      <th data-column="modelo" className="px-3 py-3">Modelo</th>
                    </>
                  ) : (
                    <th data-column="modelo" className="px-3 py-3">Marca/Modelo</th>
                  )}
                  <th data-column="patrimonio" className="px-3 py-3">Patrimônio</th>
                  <th
                    data-column="tipo"
                    data-sort={category === "computador" ? "none" : undefined}
                    className="px-3 py-3"
                  >
                    Tipo
                  </th>
                  {category === "smartphone" ? (
                    <th data-column="telefone" className="px-3 py-3">
                      Nº de telefone
                    </th>
                  ) : null}
                  {category === "computador" ? (
                    <>
                      <th data-column="processador" className="px-3 py-3">Processador</th>
                      <th data-column="ram" className="px-3 py-3">RAM</th>
                      <th data-column="armazenamento" className="px-3 py-3">
                        Armazenamento
                      </th>
                    </>
                  ) : null}
                  <th data-column="serie" className="px-3 py-3">Série</th>
                  <th data-column="localizacao" className="px-3 py-3">Localização</th>
                  <th data-column="filial" className="px-3 py-3">Filial</th>
                  <th data-column="desde" className="px-3 py-3">Desde</th>
                  <th data-column="responsavel" className="px-3 py-3">Responsável</th>
                  <th data-column="setor" className="px-3 py-3">Setor</th>
                  <th data-column="situacao" className="px-3 py-3">Situação</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {equipments.map((item) => (
                  <tr
                    key={item.id}
                    data-edit-row
                    className="cursor-pointer align-middle hover:bg-slate-50"
                  >
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="imagem" className="px-3 py-3">
                      <EntityPhoto path={item.photo_path} alt={item.name} size="md" />
                    </td>
                    <td data-column="item" className="px-5 py-3">
                      <p className="min-w-0 truncate font-medium text-slate-800">{item.name}</p>
                    </td>
                    {splitBrandModel ? (
                      <>
                        <td
                          data-column="marca"
                          data-sort-value={item.brand}
                          className="px-[4.5px] py-3 text-center text-slate-600"
                        >
                          <BrandLogo brand={item.brand} />
                        </td>
                        <td data-column="modelo" className="px-3 py-3 text-slate-600">
                          {item.model || "—"}
                        </td>
                      </>
                    ) : (
                      <td
                        data-column="modelo"
                        data-sort-value={[item.brand, item.model].filter(Boolean).join(" ")}
                        className="px-3 py-3 text-slate-600"
                      >
                        {[item.brand, item.model].filter(Boolean).join(" ") || "—"}
                      </td>
                    )}
                    <td data-column="patrimonio" className="px-3 py-3 font-mono text-xs text-slate-600">
                      {item.asset_tag || "—"}
                    </td>
                    <td data-column="tipo" className="px-3 py-3 text-slate-600">
                      {category === "computador" ? (
                        // Notebook ou desktop aparecem pelo ícone, com o texto no título.
                        <span
                          className={`inline-flex h-9 w-9 items-center justify-center ${
                            item.type === "desktop" ? "text-slate-700" : "text-sky-700"
                          }`}
                          title={equipmentTypeLabel(item.type)}
                          aria-label={equipmentTypeLabel(item.type)}
                        >
                          <Icon
                            name={item.type === "desktop" ? "desktop" : "notebook"}
                            className="h-6 w-6"
                          />
                        </span>
                      ) : (
                        equipmentTypeLabel(item.type)
                      )}
                    </td>
                    {category === "smartphone" ? (
                      <td
                        data-column="telefone"
                        className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-600"
                      >
                        {item.phone_number || "—"}
                      </td>
                    ) : null}
                    {category === "computador" ? (
                      <>
                        <td data-column="processador" className="max-w-[14rem] px-3 py-3 text-slate-600">
                          <span className="block truncate" title={item.processor || undefined}>
                            {item.processor || "—"}
                          </span>
                        </td>
                        <td
                          data-column="ram"
                          className="whitespace-nowrap px-3 py-3 text-slate-600"
                        >
                          {ramLabel(item.ram, item.ram_type)}
                        </td>
                        <td
                          data-column="armazenamento"
                          className="whitespace-nowrap px-3 py-3 text-slate-600"
                        >
                          {storageLabel(item.storage_type, item.storage_gb)}
                        </td>
                      </>
                    ) : null}
                    <td data-column="serie" className="px-3 py-3 font-mono text-xs text-slate-600">
                      {item.serial || "—"}
                    </td>
                    <td data-column="localizacao" className="px-3 py-3 text-slate-600">
                      {item.location || "—"}
                    </td>
                    <td data-column="filial" className="px-3 py-3 text-slate-600">
                      {item.branch_name ?? "—"}
                    </td>
                    <td data-column="desde" className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">
                      {formatDateTime(item.created_at)}
                    </td>
                    <td data-column="responsavel" className="px-3 py-3 text-slate-600">{item.user_name ?? "—"}</td>
                    <td data-column="setor" className="px-3 py-3 text-slate-600">{item.sector_name ?? "—"}</td>
                    <td data-column="situacao" className="px-3 py-3 text-center">
                      <span
                        className={`inline-flex h-7 min-w-24 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                          statusStyles[item.status] ?? statusStyles.descartado
                        }`}
                      >
                        {equipmentStatusLabel(item.status)}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-row flex-nowrap items-center gap-1.5">
                        <ModalForm
                          label="Editar"
                          title={`Editar ${meta.label.toLowerCase()}`}
                          description={item.name}
                          icon="editar"
                          variant="link"
                          iconOnly
                          triggerAttrs={{ "data-edit-trigger": "" }}
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <EquipmentForm
                            category={category}
                            equipment={item}
                            fields={fields}
                            values={equipmentFieldValues(item.id)}
                            users={users}
                            sectors={sectors}
                            branches={branches}
                          />
                        </ModalForm>
                        <ConfirmAction
                          action={deleteEquipmentAction}
                          fields={{ equipment_id: item.id }}
                          title={`Excluir ${meta.label.toLowerCase()}`}
                          description={item.name}
                          warning="Equipamentos vinculados a chamados ou movimentações não podem ser excluídos. Nesse caso, altere a situação para “Descartado”."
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
        ) : (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Nenhum registro em {meta.plural.toLowerCase()}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Use o botão <span className="font-medium">+ {createButtonLabel}</span> para cadastrar o
              primeiro item.
            </p>
          </div>
        )}
      </Card>

      {editing ? (
        <ModalForm
          label={`Editar ${meta.label.toLowerCase()}`}
          title={`Editar ${meta.label.toLowerCase()}`}
          description={editing.name}
          defaultOpen
          hideTrigger
        >
          <EquipmentForm
            category={category}
            equipment={editing}
            fields={fields}
            values={editingValues}
            users={users}
            sectors={sectors}
            branches={branches}
          />
        </ModalForm>
      ) : null}
    </div>
  );
}
