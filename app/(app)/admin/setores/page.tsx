import { createSectorAction, deleteSectorAction, updateSectorAction } from "@/lib/actions";
import { requireStaff } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { listBranches, listSectors } from "@/lib/queries";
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
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import { formatDateTime, type BranchRow, type SectorRow } from "@/lib/types";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { SectorBranchFields } from "@/components/sector-branch-fields";

const errors: Record<string, string> = {
  dados: "Informe o nome do setor com pelo menos 2 caracteres.",
  duplicado: "Já existe um setor com esse nome.",
  em_uso:
    "Este setor está vinculado a usuários ou chamados e não pode ser excluído. Renomeie o setor ou troque os vínculos antes de excluir.",
  permissao:
    "Você só pode gerenciar setores das filiais pelas quais responde.",
};

function SectorFields({
  sector,
  branches,
  defaultBranchId,
}: {
  sector?: SectorRow;
  branches: BranchRow[];
  defaultBranchId?: string;
}) {
  const id = sector?.id ?? "novo";
  return (
    <>
      <div>
        <label className={labelClass} htmlFor={`name-${id}`}>
          Nome do setor
        </label>
        <input
          id={`name-${id}`}
          name="name"
          required
          minLength={2}
          defaultValue={sector?.name}
          placeholder="Ex.: Financeiro"
          className={inputClass}
        />
      </div>
      <SectorBranchFields
        id={String(id)}
        branches={branches}
        initialIds={sector?.branch_ids ?? (sector?.branch_id ? [sector.branch_id] : [])}
        defaultBranchId={defaultBranchId}
      />
      <div>
        <label className={labelClass} htmlFor={`notes-${id}`}>
          Observações
        </label>
        <textarea
          id={`notes-${id}`}
          name="notes"
          rows={3}
          defaultValue={sector?.notes}
          placeholder="Responsável, ramal, centro de custo…"
          className={`${inputClass} resize-y`}
        />
      </div>
    </>
  );
}

export default async function SectorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaff();
  const params = await searchParams;
  const scope = branchScope(actor);
  const technician = actor.role === "agente";
  // Técnico vê apenas os setores das filiais pelas quais responde.
  const allSectors = listSectors().filter(
    (sector) => !scope || sector.branch_ids.some((branchId) => scope.includes(branchId)),
  );
  const branches = listBranches().filter((branch) => !scope || scope.includes(branch.id));
  const defaultBranchId = scope && scope.length ? String(scope[0]) : "";
  const canCreate = !technician || Boolean(scope && scope.length);
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const filial = typeof params.filial === "string" ? params.filial : "";
  const sectors = allSectors.filter(
    (sector) =>
      (!filial || sector.branch_ids.includes(Number(filial))) &&
      (!q ||
        [sector.name, sector.notes, sector.branch_names ?? ""]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(q))),
  );

  const error = typeof params.erro === "string" ? errors[params.erro] : undefined;
  const editingId = Number(params.editar ?? 0) || null;
  const editing = editingId ? sectors.find((sector) => sector.id === editingId) : undefined;

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Setores"
        subtitle="Áreas da empresa usadas no cadastro de usuários e no preenchimento automático dos chamados."
        action={
          canCreate ? (
            <ModalForm
              label="Novo"
              title="Novo setor"
              description={
                technician
                  ? "O setor é criado na filial em que você atua e aparece no cadastro de usuários dela."
                  : "O setor aparece no dropdown de cadastro de usuários e preenche o chamado."
              }
            >
              <form action={createSectorAction} className="space-y-3">
                <SectorFields branches={branches} defaultBranchId={defaultBranchId} />
                <div className="flex justify-end gap-2 pt-1">
                  <ModalCancel />
                  <button type="submit" className={buttonPrimary}>
                    <Icon name="check" className="h-4 w-4" />
                    Cadastrar setor
                  </button>
                </div>
              </form>
            </ModalForm>
          ) : null
        }
      />

      {error ? (
        <div className="alert-inline alert-inline-error">
          {error}
        </div>
      ) : null}

      {technician && !canCreate ? (
        <div className="alert-inline alert-inline-error">
          Você ainda não é técnico responsável por nenhuma filial, então não há setores para
          mostrar. Peça ao administrador para vincular você em Administração → Cidades e filiais.
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome, filial ou observação…"
        activeCount={filial ? 1 : 0}
        clearHref="/admin/setores"
        right={
          <ColumnPicker
            columns={[
              { key: "setor", label: "Setor" },
              { key: "filial", label: "Filial" },
              { key: "usuarios", label: "Usuários" },
              { key: "observacoes", label: "Observações" },
              { key: "desde", label: "Desde" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Filial" htmlFor="filial">
          <select id="filial" name="filial" defaultValue={filial} className={inputClass}>
            <option value="">Todas as filiais</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.city_name} · {branch.name}
              </option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Setores"
          hint="Cada setor agrupa usuários e chamados das filiais escolhidas."
          count={`${sectors.length} de ${allSectors.length}`}
        />
        {sectors.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="setor" className="px-5 py-3">Setor</th>
                  <th data-column="filial" className="px-3 py-3">Filial</th>
                  <th data-column="usuarios" className="w-28 px-3 py-3 text-center">Usuários</th>
                  <th data-column="observacoes" className="px-3 py-3">Observações</th>
                  <th data-column="desde" className="px-3 py-3">Desde</th>
                  <th data-column="acoes" className="w-full px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sectors.map((sector) => (
                  <tr
                    key={sector.id}
                    data-edit-row
                    className="cursor-pointer align-middle hover:bg-slate-50"
                  >
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="setor" className="px-5 py-3">
                      <p className="font-medium text-slate-800">{sector.name}</p>
                    </td>
                    <td data-column="filial" className="px-3 py-3 text-slate-600">
                      {sector.branch_names ?? "—"}
                    </td>
                    <td data-column="usuarios" className="px-3 py-3 text-center">
                      <span className="inline-flex h-8 min-w-20 items-center justify-center whitespace-nowrap rounded-lg bg-slate-50 px-3 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                        {sector.users_count}
                      </span>
                    </td>
                    <td
                      data-column="observacoes"
                      className="max-w-[18rem] px-3 py-3 text-xs text-slate-600"
                    >
                      {sector.notes ? (
                        <span className="block truncate" title={sector.notes}>
                          {sector.notes}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td
                      data-column="desde"
                      className="whitespace-nowrap px-3 py-3 text-xs text-slate-600"
                    >
                      {formatDateTime(sector.created_at)}
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-row flex-nowrap items-center justify-end gap-1.5">
                        <ModalForm
                          label="Editar"
                          title="Editar setor"
                          description={sector.name}
                          icon="editar"
                          variant="link"
                          iconOnly
                          triggerAttrs={{ "data-edit-trigger": "" }}
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <form action={updateSectorAction} className="space-y-3">
                            <input type="hidden" name="sector_id" value={sector.id} />
                            <SectorFields sector={sector} branches={branches} />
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
                          action={deleteSectorAction}
                          fields={{ sector_id: sector.id }}
                          title="Excluir setor"
                          description={sector.name}
                          warning="Setores em uso por usuários ou chamados não podem ser excluídos."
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
            <p className="text-sm font-semibold text-slate-700">Nenhum setor cadastrado</p>
            <p className="mt-1 text-sm text-slate-500">
              Use o botão <span className="font-medium">Novo setor</span> para cadastrar o
              primeiro.
            </p>
          </div>
        )}
      </Card>

      {editing ? (
        <ModalForm
          label="Editar setor"
          title="Editar setor"
          description={editing.name}
          defaultOpen
          hideTrigger
        >
          <form action={updateSectorAction} className="space-y-3">
            <input type="hidden" name="sector_id" value={editing.id} />
            <SectorFields sector={editing} branches={branches} />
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
