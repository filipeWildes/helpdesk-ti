import {
  createEquipmentAction,
  deleteEquipmentAction,
  updateEquipmentAction,
} from "@/lib/actions";
import {
  equipmentFieldValues,
  getEquipmentSummary,
  listEquipmentByCategory,
  listFormFields,
  listSectors,
  listUsers,
} from "@/lib/queries";
import { EquipmentFormFields } from "@/components/equipment-form-fields";
import { ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import {
  Card,
  PageHeader,
  StatCard,
  buttonPrimary,
  buttonSecondary,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { EntityPhoto } from "@/components/images";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { inputClass } from "@/components/ui";
import {
  EQUIPMENT_STATUSES,
  equipmentCategoryMeta,
  equipmentStatusLabel,
  equipmentTypeLabel,
  formatDateTime,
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
};

function EquipmentForm({
  category,
  equipment,
  fields,
  values,
  users,
  sectors,
}: {
  category: EquipmentCategory;
  equipment?: EquipmentRow;
  fields: FormFieldRow[];
  values: Record<number, string>;
  users: UserRow[];
  sectors: SectorRow[];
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
      />
      <div className="flex justify-end pt-1">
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
}: {
  category: EquipmentCategory;
  error: string | null;
  ok: string | null;
  editingId: number | null;
  createOpen?: boolean;
  filters?: { q?: string; status?: string; responsavel?: string; tipo?: string };
}) {
  const meta = equipmentCategoryMeta(category)!;
  const displayLabel =
    category === "smartphone"
      ? "Smartphone/Tablet"
      : meta.label.replace(/(^|\/)([a-z])/g, (_, separator, letter) => separator + letter.toUpperCase());
  const allEquipments = listEquipmentByCategory(category);
  const q = filters.q?.trim().toLowerCase() ?? "";
  const statusFilter = filters.status ?? "";
  const ownerFilter = filters.responsavel ?? "";
  const typeFilter = filters.tipo ?? "";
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
    return matchesQ && matchesStatus && matchesOwner && matchesType;
  });
  const summary = getEquipmentSummary(category);
  const users = listUsers();
  const sectors = listSectors();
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
              : "Demais equipamentos de TI, com responsável, localização e situação."
        }
        action={
          <ModalForm
            label={`Novo ${displayLabel}`}
            title={`Novo ${displayLabel}`}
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
            />
          </ModalForm>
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

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total"
          value={summary.total}
          hint={`${summary.emUso} em uso · ${summary.livres} livres`}
          icon="equipamentos"
          tone="sky"
        />
        <StatCard
          label="Manutenção / defeito"
          value={summary.manutencao + summary.defeito}
          hint={`${summary.manutencao} em manutenção · ${summary.defeito} com defeito · ${summary.descartados} descartados`}
          icon="alerta"
          tone={summary.defeito ? "rose" : summary.manutencao ? "amber" : "emerald"}
        />
        {category === "computador" ? (
          <>
            <StatCard label="Notebooks" value={summary.notebooks} icon="equipamentos" tone="indigo" />
            <StatCard label="Desktops" value={summary.desktops} icon="equipamentos" tone="slate" />
          </>
        ) : (
          <StatCard
            label="Sem responsável"
            value={equipments.filter((item) => !item.user_id).length}
            hint="Disponíveis para vincular"
            icon="usuarios"
            tone="indigo"
          />
        )}
      </div>

      <ListToolbar
        q={filters.q ?? ""}
        placeholder="Buscar por nome, patrimônio, marca ou responsável…"
        activeCount={[statusFilter, ownerFilter, typeFilter].filter(Boolean).length}
        clearHref={meta.path}
        right={
          <ColumnPicker
            columns={[
              { key: "item", label: "Equipamento" },
              { key: "responsavel", label: "Responsável" },
              { key: "setor", label: "Setor" },
              { key: "situacao", label: "Situação" },
              { key: "acoes", label: "Ações" },
            ]}
            storageKey={`equipamentos-${category}`}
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
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {equipments.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="item" className="px-5 py-3">Equipamento</th>
                  <th data-column="responsavel" className="px-3 py-3">Responsável</th>
                  <th data-column="setor" className="px-3 py-3">Setor</th>
                  <th data-column="situacao" className="px-3 py-3">Situação</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {equipments.map((item) => (
                  <tr key={item.id} className="align-top hover:bg-slate-50">
                    <td data-column="item" className="px-5 py-3">
                      <div className="flex items-start gap-3">
                        <EntityPhoto path={item.photo_path} alt={item.name} size="md" />
                        <div className="min-w-0">
                      <p className="font-medium text-slate-800">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {[item.brand, item.model].filter(Boolean).join(" ") || "—"}
                        {item.asset_tag ? ` · ${item.asset_tag}` : ""}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {equipmentTypeLabel(item.type)}
                        {item.serial ? ` · Série ${item.serial}` : ""}
                        {item.location ? ` · ${item.location}` : ""}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        desde {formatDateTime(item.created_at)}
                      </p>
                        </div>
                      </div>
                    </td>
                    <td data-column="responsavel" className="px-3 py-3 text-slate-600">{item.user_name ?? "—"}</td>
                    <td data-column="setor" className="px-3 py-3 text-slate-600">{item.sector_name ?? "—"}</td>
                    <td data-column="situacao" className="px-3 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                          statusStyles[item.status] ?? statusStyles.descartado
                        }`}
                      >
                        {equipmentStatusLabel(item.status)}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-col items-start gap-2">
                        <ModalForm
                          label="Editar"
                          title={`Editar ${meta.label.toLowerCase()}`}
                          description={item.name}
                          icon="editar"
                          variant="link"
                        >
                          <EquipmentForm
                            category={category}
                            equipment={item}
                            fields={fields}
                            values={equipmentFieldValues(item.id)}
                            users={users}
                            sectors={sectors}
                          />
                        </ModalForm>
                        <ConfirmAction
                          action={deleteEquipmentAction}
                          fields={{ equipment_id: item.id }}
                          title={`Excluir ${meta.label.toLowerCase()}`}
                          description={item.name}
                          warning="Equipamentos vinculados a chamados ou movimentações não podem ser excluídos. Nesse caso, altere a situação para “Descartado”."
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
              Use o botão <span className="font-medium">Novo {meta.label.toLowerCase()}</span> para
              cadastrar o primeiro item.
            </p>
          </div>
        )}
      </Card>

      <p className="mt-4 text-xs text-slate-400">
        Campos técnicos exibidos:{" "}
        {category === "computador"
          ? "processador, frequência, geração, RAM, DDR, armazenamento e GB."
          : category === "smartphone"
            ? "telefone, G-mail, IMEI 1, IMEI 2, série e observações."
            : "tipo, patrimônio, série, marca/modelo, localização e observações."}
      </p>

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
          />
        </ModalForm>
      ) : null}
    </div>
  );
}
