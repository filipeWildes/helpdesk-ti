import { createTeamAction, updateTeamAction } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { listPriorities, listTeams } from "@/lib/queries";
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
import { formatMinutes, type TeamRow } from "@/lib/types";
import { ListToolbar } from "@/components/list-toolbar";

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
  const teams = allTeams.filter(
    (team) => !q || [team.name, team.description].some((value) => value.toLowerCase().includes(q)),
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
              <div className="flex justify-end pt-1">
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
            : "Informe um nome com pelo menos 2 caracteres."}
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome ou descrição da fila…"
        activeCount={0}
        clearHref="/filas"
        showImageToggle={false}
      />

      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto pr-1 xl:grid-cols-2">
        {teams.map((team) => (
          <Card key={team.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold text-slate-900">{team.name}</h2>
                <p className="mt-1 text-sm text-slate-500">{team.description || "Sem descrição"}</p>
                <p className="mt-2 text-xs text-slate-500">
                  SLA base: resposta {formatMinutes(team.response_minutes)} · solução{" "}
                  {formatMinutes(team.resolution_minutes)}
                </p>
              </div>
              <ModalForm
                label="Editar"
                title="Editar fila"
                description={team.name}
                icon="editar"
                variant="secondary"
              >
                <form action={updateTeamAction} className="space-y-3">
                  <input type="hidden" name="team_id" value={team.id} />
                  <TeamFields team={team} />
                  <div className="flex justify-end pt-1">
                    <button type="submit" className={buttonPrimary}>
                      <Icon name="check" className="h-4 w-4" />
                      Salvar fila
                    </button>
                  </div>
                </form>
              </ModalForm>
            </div>
          </Card>
        ))}
      </div>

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
