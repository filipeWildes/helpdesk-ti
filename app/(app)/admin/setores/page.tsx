import { createSectorAction, deleteSectorAction, updateSectorAction } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { listSectors } from "@/lib/queries";
import {
  Card,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import { formatDateTime, type SectorRow } from "@/lib/types";
import { ColumnPicker, ListToolbar } from "@/components/list-toolbar";

const errors: Record<string, string> = {
  dados: "Informe o nome do setor com pelo menos 2 caracteres.",
  duplicado: "Já existe um setor com esse nome.",
  em_uso:
    "Este setor está vinculado a usuários ou chamados e não pode ser excluído. Renomeie o setor ou troque os vínculos antes de excluir.",
};

function SectorFields({ sector }: { sector?: SectorRow }) {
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
  await requireAdmin();
  const params = await searchParams;
  const allSectors = listSectors();
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const sectors = allSectors.filter(
    (sector) => !q || [sector.name, sector.notes].some((value) => value.toLowerCase().includes(q)),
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
          <ModalForm
            label="Novo setor"
            title="Novo setor"
            description="O setor aparece no dropdown de cadastro de usuários e preenche o chamado."
          >
            <form action={createSectorAction} className="space-y-3">
              <SectorFields />
              <div className="flex justify-end pt-1">
                <button type="submit" className={buttonPrimary}>
                  <Icon name="check" className="h-4 w-4" />
                  Cadastrar setor
                </button>
              </div>
            </form>
          </ModalForm>
        }
      />

      {error ? (
        <div className="alert-inline alert-inline-error">
          {error}
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome ou observação do setor…"
        activeCount={0}
        clearHref="/admin/setores"
        showImageToggle={false}
        right={
          <ColumnPicker
            columns={[
              { key: "setor", label: "Setor" },
              { key: "usuarios", label: "Usuários" },
              { key: "acoes", label: "Ações" },
            ]}
            storageKey="setores"
          />
        }
      />

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {sectors.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="setor" className="px-5 py-3">Setor</th>
                  <th data-column="usuarios" className="px-3 py-3">Usuários</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sectors.map((sector) => (
                  <tr key={sector.id} className="align-top hover:bg-slate-50">
                    <td data-column="setor" className="px-5 py-3">
                      <p className="font-medium text-slate-800">{sector.name}</p>
                      {sector.notes ? (
                        <p className="text-xs text-slate-500">{sector.notes}</p>
                      ) : null}
                      <p className="text-[11px] text-slate-400">
                        desde {formatDateTime(sector.created_at)}
                      </p>
                    </td>
                    <td data-column="usuarios" className="px-3 py-3 text-slate-600">{sector.users_count}</td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-col items-start gap-2">
                        <ModalForm
                          label="Editar"
                          title="Editar setor"
                          description={sector.name}
                          icon="editar"
                          variant="link"
                        >
                          <form action={updateSectorAction} className="space-y-3">
                            <input type="hidden" name="sector_id" value={sector.id} />
                            <SectorFields sector={sector} />
                            <div className="flex justify-end pt-1">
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
            <SectorFields sector={editing} />
            <div className="flex justify-end pt-1">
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
