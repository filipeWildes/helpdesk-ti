import { createTeamAction, deleteTeamAction, updateTeamAction } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { listPriorities, listTeams } from "@/lib/queries";
import {
  Card,
  PageHeader,
  buttonPrimary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import { formatMinutes, type TeamRow } from "@/lib/types";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";

function TeamFields({ team }: { team?: TeamRow }) {
  const id = team?.id ?? "nova";
  return (
    <>
      <div>
        <label className={labelClass} htmlFor={`name-${id}`}>
          Nome da fila
        </label>
        <input
          id={`name-${id}`}
          name="name"
          required
          minLength={2}
          defaultValue={team?.name}
          className={inputClass}
          placeholder="Ex.: Suporte Nível 2"
        />
      </div>
      <div>
        <label className={labelClass} htmlFor={`description-${id}`}>
          Descrição
        </label>
        <input
          id={`description-${id}`}
          name="description"
          defaultValue={team?.description}
          className={inputClass}
          placeholder="Escopo da fila"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass} htmlFor={`response-${id}`}>
            Resposta (min)
          </label>
          <input
            id={`response-${id}`}
            name="response_minutes"
            type="number"
            min={5}
            step={5}
            defaultValue={team?.response_minutes ?? 60}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor={`resolution-${id}`}>
            Solução (min)
          </label>
          <input
            id={`resolution-${id}`}
            name="resolution_minutes"
            type="number"
            min={15}
            step={15}
            defaultValue={team?.resolution_minutes ?? 480}
            className={inputClass}
          />
        </div>
      </div>
    </>
  );
}

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const allTeams = listTeams();
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const rawSla = typeof params.sla === "string" ? params.sla : "";
  const sla = ["curto", "medio", "longo"].includes(rawSla) ? rawSla : "";
  const teams = allTeams.filter(
    (team) =>
      (!sla ||
        (sla === "curto"
          ? team.resolution_minutes <= 120
          : sla === "medio"
            ? team.resolution_minutes > 120 && team.resolution_minutes <= 480
            : team.resolution_minutes > 480)) &&
      (!q || [team.name, team.description].some((value) => value.toLowerCase().includes(q))),
  );
  const priorities = listPriorities();
  const error = typeof params.erro === "string" ? params.erro : null;

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Filas e SLA"
        subtitle="Defina as equipes responsáveis e os prazos de atendimento."
        action={
          <ModalForm
            label="Nova fila"
            title="Nova fila"
            description="Os prazos abaixo são a base do SLA. A prioridade do chamado ajusta o prazo final."
          >
            <form action={createTeamAction} className="space-y-3">
              <TeamFields />
              <div className="flex justify-end gap-2 pt-1">
                <ModalCancel />
                <button type="submit" className={buttonPrimary}>
                  <Icon name="check" className="h-4 w-4" />
                  Criar fila
                </button>
              </div>
            </form>
          </ModalForm>
        }
      />

      {error ? (
        <div className="alert-inline alert-inline-error">
          {error === "duplicada"
            ? "Já existe uma fila com esse nome."
            : error === "em_uso"
              ? "Esta fila possui chamados, usuários ou categorias vinculados e não pode ser excluída."
              : "Informe um nome com pelo menos 2 caracteres."}
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome ou descrição da fila…"
        activeCount={sla ? 1 : 0}
        clearHref="/filas"
        right={<ColumnPicker />}
      >
        <FilterField label="SLA de solução" htmlFor="sla">
          <select id="sla" name="sla" defaultValue={sla} className={inputClass}>
            <option value="">Todos os prazos</option>
            <option value="curto">Até 2 horas</option>
            <option value="medio">De 2 a 8 horas</option>
            <option value="longo">Acima de 8 horas</option>
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Filas de atendimento</h2>
            <p className="text-xs text-slate-500">
              Prazos base usados no cálculo do SLA de cada chamado.
            </p>
          </div>
        </div>
        {teams.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="fila" className="px-5 py-3">Fila</th>
                  <th data-column="descricao" className="px-3 py-3">Descrição</th>
                  <th data-column="resposta" className="px-3 py-3">Resposta</th>
                  <th data-column="solucao" className="px-3 py-3">Solução</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teams.map((team) => (
                  <tr
                    key={team.id}
                    data-edit-row
                    className="cursor-pointer align-middle hover:bg-slate-50"
                  >
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-2 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="fila" className="px-5 py-2">
                      <p className="font-medium text-slate-800">{team.name}</p>
                    </td>
                    <td data-column="descricao" className="px-3 py-2 text-slate-600">
                      {team.description || "Sem descrição"}
                    </td>
                    <td data-column="resposta" className="px-3 py-2 text-center">
                      <span className="inline-flex h-7 min-w-24 items-center justify-center whitespace-nowrap rounded-lg bg-sky-50 px-2.5 text-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
                        {formatMinutes(team.response_minutes)}
                      </span>
                    </td>
                    <td data-column="solucao" className="px-3 py-2 text-center">
                      <span className="inline-flex h-7 min-w-24 items-center justify-center whitespace-nowrap rounded-lg bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                        {formatMinutes(team.resolution_minutes)}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-2">
                      <div className="flex flex-row flex-nowrap items-center gap-1.5">
                        <ModalForm
                          label="Editar"
                          title="Editar fila"
                          description={team.name}
                          icon="editar"
                          variant="link"
                          iconOnly
                          triggerAttrs={{ "data-edit-trigger": "" }}
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <form action={updateTeamAction} className="space-y-3">
                            <input type="hidden" name="team_id" value={team.id} />
                            <TeamFields team={team} />
                            <div className="flex justify-end gap-2 pt-1">
                              <ModalCancel />
                              <button type="submit" className={buttonPrimary}>
                                <Icon name="check" className="h-4 w-4" />
                                Salvar fila
                              </button>
                            </div>
                          </form>
                        </ModalForm>
                        <ConfirmAction
                          action={deleteTeamAction}
                          fields={{ team_id: team.id }}
                          title="Excluir fila"
                          description={team.name}
                          warning="A fila e os prazos de SLA dela são removidos. Filas em uso por chamados, usuários ou categorias não podem ser excluídas."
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
            <p className="text-sm font-semibold text-slate-700">Nenhuma fila cadastrada</p>
            <p className="mt-1 text-sm text-slate-500">
              Use o botão <span className="font-medium">Nova fila</span> para criar a primeira
              fila com prazos de SLA.
            </p>
          </div>
        )}
      </Card>

      <Card className="mt-6 p-5 text-sm text-slate-600">
        <p className="font-semibold text-slate-800">Como o prazo é ajustado pela prioridade</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
          {priorities.map((priority) => (
            <p
              key={priority.id}
              className={`rounded-lg px-3 py-2 ${
                priority.factor <= 0.3
                  ? "bg-rose-50 text-rose-700"
                  : priority.factor <= 0.6
                    ? "bg-orange-50 text-orange-700"
                    : priority.factor <= 1.1
                      ? "bg-sky-50 text-sky-700"
                      : "bg-slate-100 text-slate-600"
              }`}
            >
              {priority.name} · {Math.round(priority.factor * 100)}% do prazo
            </p>
          ))}
        </div>
      </Card>
    </div>
  );
}
