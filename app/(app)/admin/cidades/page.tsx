import {
  createBranchAction,
  createCityAction,
  deleteBranchAction,
  deleteCityAction,
  updateBranchAction,
  updateCityAction,
} from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { listBranches, listCities, listStaff } from "@/lib/queries";
import {
  Card,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import { BranchTechnicianFields } from "@/components/branch-technician-fields";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { formatDateTime, type BranchRow, type CityRow } from "@/lib/types";

const errors: Record<string, string> = {
  dados: "Informe o nome com pelo menos 2 caracteres.",
  duplicado: "Já existe uma cidade com esse nome.",
  cidade: "Escolha a cidade da filial.",
  filial_duplicada: "Já existe uma filial com esse nome nessa cidade.",
  cidade_com_filiais:
    "Esta cidade possui filiais cadastradas e não pode ser excluída. Exclua as filiais primeiro.",
  filial_em_uso:
    "Esta filial está vinculada a usuários ou chamados e não pode ser excluída. Troque os vínculos antes de excluir.",
};

function CityFields({ city }: { city?: CityRow }) {
  const id = city?.id ?? "nova";
  return (
    <>
      <div>
        <label className={labelClass} htmlFor={`city-name-${id}`}>
          Nome da cidade
        </label>
        <input
          id={`city-name-${id}`}
          name="name"
          required
          minLength={2}
          defaultValue={city?.name}
          placeholder="Ex.: São Paulo"
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor={`city-state-${id}`}>
          UF
        </label>
        <input
          id={`city-state-${id}`}
          name="state"
          maxLength={2}
          defaultValue={city?.state}
          placeholder="SP"
          className={`${inputClass} uppercase`}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor={`city-notes-${id}`}>
          Observações
        </label>
        <textarea
          id={`city-notes-${id}`}
          name="notes"
          rows={3}
          defaultValue={city?.notes}
          placeholder="Região atendida, contato local…"
          className={`${inputClass} resize-y`}
        />
      </div>
    </>
  );
}

function BranchFields({
  branch,
  cities,
  staff,
}: {
  branch?: BranchRow;
  cities: CityRow[];
  /** Só os dados usados no seletor: o formulário é um componente cliente. */
  staff: Array<{ id: number; name: string }>;
}) {
  const id = branch?.id ?? "nova";
  return (
    <>
      <div>
        <label className={labelClass} htmlFor={`branch-city-${id}`}>
          Cidade
        </label>
        <select
          id={`branch-city-${id}`}
          name="city_id"
          required
          defaultValue={branch?.city_id ? String(branch.city_id) : String(cities[0]?.id ?? "")}
          className={inputClass}
        >
          {cities.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name}
              {city.state ? `/${city.state}` : ""}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelClass} htmlFor={`branch-name-${id}`}>
          Nome da filial
        </label>
        <input
          id={`branch-name-${id}`}
          name="name"
          required
          minLength={2}
          defaultValue={branch?.name}
          placeholder="Ex.: Filial Centro"
          className={inputClass}
        />
      </div>
      <BranchTechnicianFields
        id={String(id)}
        staff={staff}
        initialIds={
          branch?.technician_ids?.length
            ? branch.technician_ids
            : branch?.technician_id
              ? [branch.technician_id]
              : []
        }
      />
      <div>
        <label className={labelClass} htmlFor={`branch-notes-${id}`}>
          Observações
        </label>
        <textarea
          id={`branch-notes-${id}`}
          name="notes"
          rows={3}
          defaultValue={branch?.notes}
          placeholder="Endereço, ramal, responsável local…"
          className={`${inputClass} resize-y`}
        />
      </div>
    </>
  );
}

export default async function CitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const cities = listCities();
  const branches = listBranches();
  const staff = listStaff();
  const staffOptions = staff.map((member) => ({ id: member.id, name: member.name }));
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const uf = typeof params.uf === "string" ? params.uf.trim().toUpperCase() : "";
  const ufs = [...new Set(cities.map((city) => city.state.toUpperCase()).filter(Boolean))].sort();

  const visibleCities = cities.filter(
    (city) =>
      (!uf || city.state.toUpperCase() === uf) &&
      (!q ||
        [city.name, city.state, city.notes].some((value) => value.toLowerCase().includes(q))),
  );
  const visibleBranches = branches.filter(
    (branch) =>
      (!uf || branch.city_state.toUpperCase() === uf) &&
      (!q ||
        [
          branch.name,
          branch.city_name,
          branch.technician_name ?? "",
          branch.technician_names ?? "",
          branch.notes,
        ].some((value) => value.toLowerCase().includes(q))),
  );

  const error = typeof params.erro === "string" ? errors[params.erro] : undefined;
  const editingCityId = Number(params.editar_cidade ?? 0) || null;
  const editingCity = editingCityId ? cities.find((city) => city.id === editingCityId) : undefined;
  const editingBranchId = Number(params.editar_filial ?? 0) || null;
  const editingBranch = editingBranchId
    ? branches.find((branch) => branch.id === editingBranchId)
    : undefined;

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Cidades e filiais"
        subtitle="Cadastre as cidades, as filiais de cada cidade e os técnicos responsáveis por filial. O chamado nasce com a filial do solicitante e já é atribuído ao responsável principal dela."
      />

      {error ? <div className="alert-inline alert-inline-error">{error}</div> : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por cidade, filial ou técnico…"
        activeCount={uf ? 1 : 0}
        clearHref="/admin/cidades"
        right={<ColumnPicker />}
      >
        <FilterField label="UF" htmlFor="uf">
          <select id="uf" name="uf" defaultValue={uf} className={inputClass}>
            <option value="">Todos os estados</option>
            {ufs.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Cidades</h2>
            <p className="text-xs text-slate-500">
              Cada cidade agrupa as filiais e pode ter várias unidades.
            </p>
          </div>
          <ModalForm
            label="Nova cidade"
            title="Nova cidade"
            description="Depois de criar a cidade, cadastre as filiais dela."
          >
            <form action={createCityAction} className="space-y-3">
              <CityFields />
              <div className="flex justify-end gap-2 pt-1">
                <ModalCancel />
                <button type="submit" className={buttonPrimary}>
                  <Icon name="check" className="h-4 w-4" />
                  Cadastrar cidade
                </button>
              </div>
            </form>
          </ModalForm>
        </div>
        {visibleCities.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200/70 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="cidade" className="px-5 py-3">Cidade</th>
                  <th data-column="uf" className="w-20 px-3 py-3 text-center">UF</th>
                  <th data-column="filiais" className="w-28 px-3 py-3 text-center">Filiais</th>
                  <th data-column="observacoes" className="px-3 py-3">Observações</th>
                  <th data-column="desde" className="px-3 py-3">Desde</th>
                  <th data-column="acoes" className="w-full px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleCities.map((city) => (
                  <tr
                    key={city.id}
                    data-edit-row
                    className="cursor-pointer align-middle hover:bg-slate-50"
                  >
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="cidade" className="px-5 py-3">
                      <p className="font-medium text-slate-800">{city.name}</p>
                    </td>
                    <td data-column="uf" className="px-3 py-3 text-center text-xs text-slate-600">
                      {city.state || "—"}
                    </td>
                    <td data-column="filiais" className="px-3 py-3 text-center">
                      <span className="inline-flex h-8 min-w-20 items-center justify-center rounded-lg bg-slate-50 px-3 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                        {city.branches_count}
                      </span>
                    </td>
                    <td data-column="observacoes" className="max-w-[18rem] px-3 py-3 text-xs text-slate-600">
                      {city.notes ? (
                        <span className="block truncate" title={city.notes}>
                          {city.notes}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td data-column="desde" className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">
                      {formatDateTime(city.created_at)}
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-row flex-nowrap items-center justify-end gap-1.5">
                        <ModalForm
                          label="Editar"
                          title="Editar cidade"
                          description={city.name}
                          icon="editar"
                          variant="link"
                          iconOnly
                          triggerAttrs={{ "data-edit-trigger": "" }}
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <form action={updateCityAction} className="space-y-3">
                            <input type="hidden" name="city_id" value={city.id} />
                            <CityFields city={city} />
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
                          action={deleteCityAction}
                          fields={{ city_id: city.id }}
                          title="Excluir cidade"
                          description={city.name}
                          warning="Cidades com filiais cadastradas não podem ser excluídas."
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
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-semibold text-slate-700">Nenhuma cidade cadastrada</p>
            <p className="mt-1 text-sm text-slate-500">
              Use o botão <span className="font-medium">Nova cidade</span> para começar.
            </p>
          </div>
        )}
      </Card>

      <Card className="mt-6 flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Filiais</h2>
            <p className="text-xs text-slate-500">
              O primeiro técnico responsável recebe automaticamente os chamados abertos nesta filial; os demais acompanham a filial.
            </p>
          </div>
          {cities.length ? (
            <ModalForm
              label="Nova filial"
              title="Nova filial"
              description="A filial pertence a uma cidade e pode ter um ou mais técnicos responsáveis."
              icon="filas"
            >
              <form action={createBranchAction} className="space-y-3">
                <BranchFields cities={cities} staff={staffOptions} />
                <div className="flex justify-end gap-2 pt-1">
                  <ModalCancel />
                  <button type="submit" className={buttonPrimary}>
                    <Icon name="check" className="h-4 w-4" />
                    Cadastrar filial
                  </button>
                </div>
              </form>
            </ModalForm>
          ) : (
            <button
              type="button"
              disabled
              title="Cadastre uma cidade antes de criar filiais."
              className={buttonPrimary}
            >
              <Icon name="novo" className="h-4 w-4" />
              Nova filial
            </button>
          )}
        </div>
        {visibleBranches.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200/70 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="filial" className="px-5 py-3">Filial</th>
                  <th data-column="cidade" className="px-3 py-3">Cidade</th>
                  <th data-column="tecnico" className="px-3 py-3">Técnico responsável</th>
                  <th data-column="usuarios" className="w-28 px-3 py-3 text-center">Usuários</th>
                  <th data-column="chamados" className="w-28 px-3 py-3 text-center">Chamados</th>
                  <th data-column="acoes" className="w-full px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleBranches.map((branch) => (
                  <tr
                    key={branch.id}
                    data-edit-row
                    className="cursor-pointer align-middle hover:bg-slate-50"
                  >
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="filial" className="px-5 py-3">
                      <p className="font-medium text-slate-800">{branch.name}</p>
                      {branch.notes ? (
                        <p className="mt-0.5 max-w-[16rem] truncate text-xs text-slate-500">
                          {branch.notes}
                        </p>
                      ) : null}
                    </td>
                    <td data-column="cidade" className="px-3 py-3 text-slate-600">
                      {branch.city_name}
                      {branch.city_state ? `/${branch.city_state}` : ""}
                    </td>
                    <td data-column="tecnico" className="px-3 py-3">
                      {branch.technician_names ? (
                        <span className="text-slate-700">{branch.technician_names}</span>
                      ) : (
                        <span className="text-xs text-slate-400">Sem responsável</span>
                      )}
                    </td>
                    <td data-column="usuarios" className="px-3 py-3 text-center text-sm font-semibold text-slate-700">
                      {branch.users_count}
                    </td>
                    <td data-column="chamados" className="px-3 py-3 text-center text-sm font-semibold text-slate-700">
                      {branch.tickets_count}
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-row flex-nowrap items-center justify-end gap-1.5">
                        <ModalForm
                          label="Editar"
                          title="Editar filial"
                          description={`${branch.city_name} · ${branch.name}`}
                          icon="editar"
                          variant="link"
                          iconOnly
                          triggerAttrs={{ "data-edit-trigger": "" }}
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <form action={updateBranchAction} className="space-y-3">
                            <input type="hidden" name="branch_id" value={branch.id} />
                            <BranchFields branch={branch} cities={cities} staff={staffOptions} />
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
                          action={deleteBranchAction}
                          fields={{ branch_id: branch.id }}
                          title="Excluir filial"
                          description={`${branch.city_name} · ${branch.name}`}
                          warning="Filiais com usuários ou chamados vinculados não podem ser excluídas."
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
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-semibold text-slate-700">Nenhuma filial cadastrada</p>
            <p className="mt-1 text-sm text-slate-500">
              {cities.length
                ? "Use o botão Nova filial para vincular uma unidade a uma cidade."
                : "Cadastre uma cidade primeiro para poder criar filiais."}
            </p>
          </div>
        )}
      </Card>

      {editingCity ? (
        <ModalForm
          label="Editar cidade"
          title="Editar cidade"
          description={editingCity.name}
          defaultOpen
          hideTrigger
        >
          <form action={updateCityAction} className="space-y-3">
            <input type="hidden" name="city_id" value={editingCity.id} />
            <CityFields city={editingCity} />
            <div className="flex justify-end gap-2 pt-1">
              <ModalCancel className={`${buttonSecondary} w-full`} />
              <button type="submit" className={`${buttonPrimary} w-full`}>
                <Icon name="check" className="h-4 w-4" />
                Salvar alterações
              </button>
            </div>
          </form>
        </ModalForm>
      ) : null}

      {editingBranch ? (
        <ModalForm
          label="Editar filial"
          title="Editar filial"
          description={`${editingBranch.city_name} · ${editingBranch.name}`}
          defaultOpen
          hideTrigger
        >
          <form action={updateBranchAction} className="space-y-3">
            <input type="hidden" name="branch_id" value={editingBranch.id} />
            <BranchFields branch={editingBranch} cities={cities} staff={staffOptions} />
            <div className="flex justify-end gap-2 pt-1">
              <ModalCancel className={`${buttonSecondary} w-full`} />
              <button type="submit" className={`${buttonPrimary} w-full`}>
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
