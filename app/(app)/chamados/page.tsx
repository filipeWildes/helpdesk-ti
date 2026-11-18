import Link from "next/link";
import { requireUser } from "@/lib/auth";
import {
  countUnreadTickets,
  listEquipment,
  listPriorities,
  listSectors,
  listStaff,
  listTeams,
  listTickets,
  viewedTicketIds,
} from "@/lib/queries";
import { availableColumns, getTicketColumns } from "@/lib/ticket-columns";
import { TicketTable } from "@/components/ticket-table";
import { Icon } from "@/components/icons";
import { ModalForm } from "@/components/modal-form";
import { TicketCreateForm } from "@/components/ticket-create-form";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import {
  AlertBanner,
  Card,
  EmptyState,
  PageHeader,
  inputClass,
  labelClass,
} from "@/components/ui";
import { AlertActionLink } from "@/components/alert-action-link";
import { isAlertDismissed } from "@/lib/alert-dismissal";
import { ticketSlaSummary } from "@/lib/sla";
import { STATUS_LABELS } from "@/lib/types";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const staff = user.role !== "solicitante";
  const isAdmin = user.role === "admin";

  const pick = (key: string, fallback: string) =>
    typeof params[key] === "string" ? (params[key] as string) : fallback;

  // O solicitante abre a lista já nos chamados ativos.
  const status = pick("status", staff ? "todos" : "abertos");
  const priority = pick("prioridade", "todas");
  const teamId = Number(pick("fila", "0")) || undefined;
  const assigneeParam = pick("responsavel", "0");
  const unassignedOnly = assigneeParam === "sem";
  const assigneeId = unassignedOnly ? undefined : Number(assigneeParam) || undefined;
  const rawSla = pick("sla", "todos");
  const sla = ["violado", "risco", "cumprido", "prazo", "sem"].includes(rawSla)
    ? rawSla
    : "todos";
  // Setor e equipamento são filtros de administrador.
  const sectorId = isAdmin ? Number(pick("setor", "0")) || undefined : undefined;
  const equipmentId = isAdmin ? Number(pick("equipamento", "0")) || undefined : undefined;
  const q = pick("q", "").trim();
  const unreadOnly = pick("leitura", "todas") === "nao_vistos";
  const unreadCount = countUnreadTickets(user);

  const rawTickets = listTickets({
    status,
    priority,
    teamId,
    assigneeId,
    unassigned: unassignedOnly,
    sectorId,
    equipmentId,
    q: q || undefined,
    unreadFor: unreadOnly ? user.id : undefined,
    requesterId: staff ? undefined : user.id,
    // A listagem mostra os chamados mais novos no topo.
    order: "desc",
    limit: 300,
  });
  // O SLA é calculado por chamado, então o recorte acontece depois da consulta.
  const slaStates: Record<string, string> = {
    violado: "breached",
    risco: "risk",
    cumprido: "met",
    prazo: "pending",
    sem: "none",
  };
  const scopedTickets =
    sla === "todos"
      ? rawTickets
      : rawTickets.filter((ticket) => ticketSlaSummary(ticket).state === slaStates[sla]);
  const seen = viewedTicketIds(
    user.id,
    scopedTickets.map((ticket) => ticket.id),
  );
  const tickets = scopedTickets.map((ticket) => ({ ...ticket, viewed: seen.has(ticket.id) }));

  const teams = listTeams();
  const priorities = listPriorities();
  const staffUsers = staff ? listStaff() : [];
  const sectors = isAdmin ? listSectors() : [];
  const equipment = isAdmin ? listEquipment() : [];
  const columns = getTicketColumns(user);

  const activeCount = [
    status !== (staff ? "todos" : "abertos"),
    priority !== "todas",
    teamId,
    assigneeId,
    unassignedOnly,
    sectorId,
    equipmentId,
    unreadOnly,
    sla !== "todos",
  ].filter(Boolean).length;

  return (
    <div className="ticket-list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Chamados"
        subtitle={`${tickets.length} ${tickets.length === 1 ? "chamado encontrado" : "chamados encontrados"}`}
        action={
          <ModalForm
            label="Novo chamado"
            title="Novo chamado"
            description="Descreva o problema com o máximo de detalhes para agilizar o atendimento."
            variant="primary"
          >
            <TicketCreateForm user={user} />
          </ModalForm>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!staff ? (
          <>
            {[
              { value: "abertos", label: "Ativos" },
              { value: "encerrados", label: "Encerrados" },
              { value: "todos", label: "Todos" },
            ].map((group) => (
              <Link
                key={group.value}
                href={`/chamados?status=${group.value}`}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  status === group.value
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {group.label}
              </Link>
            ))}
          </>
        ) : (
          <>
            <Link
              href="/chamados?status=todos"
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                unreadOnly
                  ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  : "bg-indigo-600 text-white"
              }`}
            >
              Todos os chamados
            </Link>
            <Link
              href="/chamados?leitura=nao_vistos&status=todos"
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${
                unreadOnly
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              {unreadCount > 0 ? (
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
                </span>
              ) : null}
              Não visualizados
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                  unreadOnly ? "bg-white/20 text-white" : "bg-indigo-100 text-indigo-700"
                }`}
              >
                {unreadCount}
              </span>
            </Link>
          </>
        )}
      </div>

      {staff && unreadCount > 0 && !(await isAlertDismissed("unread-tickets")) ? (
        <AlertBanner
          title={
            unreadCount === 1
              ? "1 chamado novo aguardando leitura"
              : `${unreadCount} chamados novos aguardando leitura`
          }
          description="Abra um chamado para marcar a leitura. Novos chamados também aparecem no alerta automático do sistema."
          className="mb-4"
          dismissKey="unread-tickets"
          action={
            <AlertActionLink
              href={unreadOnly ? "/chamados" : "/chamados?leitura=nao_vistos&status=todos"}
              alertKey="unread-tickets"
              className="rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-red-700 shadow-sm hover:bg-red-50"
            >
              {unreadOnly ? "Ver todos os chamados" : "Ver não visualizados"}
            </AlertActionLink>
          }
        />
      ) : null}

      <ListToolbar
        q={q}
        placeholder="Buscar por assunto, descrição ou número…"
        activeCount={activeCount}
        clearHref={staff ? "/chamados?status=todos" : "/chamados?status=abertos"}
        right={
          <ColumnPicker
            columns={availableColumns(user.role).map((column) => ({ key: column.key, label: column.label }))}
            storageKey={`chamados-${user.role}`}
          />
        }
      >
        <FilterField label="Status" htmlFor="status">
          <select id="status" name="status" defaultValue={status} className={inputClass}>
            <option value="todos">Todos</option>
            {!staff ? (
              <>
                <option value="abertos">Ativos</option>
                <option value="encerrados">Encerrados</option>
              </>
            ) : null}
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </FilterField>
        {staff ? (
          <FilterField label="Leitura" htmlFor="leitura">
            <select id="leitura" name="leitura" defaultValue={unreadOnly ? "nao_vistos" : "todas"} className={inputClass}>
              <option value="todas">Todos os chamados</option>
              <option value="nao_vistos">Apenas não visualizados</option>
            </select>
          </FilterField>
        ) : null}
        <FilterField label="Prioridade" htmlFor="prioridade">
          <select id="prioridade" name="prioridade" defaultValue={priority} className={inputClass}>
            <option value="todas">Todas</option>
            {priorities.map((option) => (
              <option key={option.id} value={option.slug}>{option.name}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Fila" htmlFor="fila">
          <select id="fila" name="fila" defaultValue={String(teamId ?? 0)} className={inputClass}>
            <option value="0">Todas as filas</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>{team.name}</option>
            ))}
          </select>
        </FilterField>
        {staff ? (
          <FilterField label="Responsável" htmlFor="responsavel">
            <select
              id="responsavel"
              name="responsavel"
              defaultValue={unassignedOnly ? "sem" : String(assigneeId ?? 0)}
              className={inputClass}
            >
              <option value="0">Qualquer</option>
              <option value="sem">Sem responsável</option>
              {staffUsers.map((agent) => (
                <option key={agent.id} value={agent.id}>{agent.name}</option>
              ))}
            </select>
          </FilterField>
        ) : null}
        {staff ? (
          <FilterField label="SLA" htmlFor="sla">
            <select id="sla" name="sla" defaultValue={sla} className={inputClass}>
              <option value="todos">Todos</option>
              <option value="violado">Violado</option>
              <option value="risco">Em risco</option>
              <option value="cumprido">Cumprido</option>
              <option value="prazo">No prazo</option>
              <option value="sem">Sem SLA</option>
            </select>
          </FilterField>
        ) : null}
        {isAdmin ? (
          <>
            <FilterField label="Setor" htmlFor="setor">
              <select id="setor" name="setor" defaultValue={String(sectorId ?? 0)} className={inputClass}>
                <option value="0">Todos os setores</option>
                {sectors.map((sector) => (
                  <option key={sector.id} value={sector.id}>{sector.name}</option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Equipamento" htmlFor="equipamento">
              <select id="equipamento" name="equipamento" defaultValue={String(equipmentId ?? 0)} className={inputClass}>
                <option value="0">Todos os equipamentos</option>
                {equipment.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}{item.asset_tag ? ` · ${item.asset_tag}` : ""}
                  </option>
                ))}
              </select>
            </FilterField>
          </>
        ) : null}
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tickets.length ? (
          <TicketTable tickets={tickets} columns={columns} fill />
        ) : (
          <EmptyState
            title="Nenhum chamado encontrado"
            description="Ajuste os filtros ou abra um novo chamado para começar."
            action={
              <ModalForm
                label="Novo chamado"
                title="Novo chamado"
                description="Descreva o problema com o máximo de detalhes para agilizar o atendimento."
              >
                <TicketCreateForm user={user} />
              </ModalForm>
            }
          />
        )}
      </Card>
    </div>
  );
}
