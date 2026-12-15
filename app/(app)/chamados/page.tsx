import { requireUser } from "@/lib/auth";
import {
  listActiveRequesters,
  listBranches,
  listCategories,
  listChannels,
  listEquipment,
  listEquipmentByUser,
  listPriorities,
  listSectors,
  listStaff,
  listTeams,
  listTickets,
  viewedTicketIds,
  viewedTicketIdsAny,
} from "@/lib/queries";
import { availableColumns, getTicketColumns } from "@/lib/ticket-columns";
import { TicketTable } from "@/components/ticket-table";
import { Icon } from "@/components/icons";
import { ModalForm } from "@/components/modal-form";
import { TicketCreateForm } from "@/components/ticket-create-form";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { SectionPanel } from "@/components/section-panel";
import { Card, EmptyState, ListHeader, PageHeader, inputClass, labelClass } from "@/components/ui";
import { TicketDraftModals } from "@/components/ticket-draft-modals";
import { TICKET_PENDING } from "@/components/ticket-pending";
import { getTicketDraft } from "@/lib/ticket-drafts";
import { readIntakePrefill } from "@/lib/microsoft-intake";
import type { TicketPrefill } from "@/components/ticket-create-form";
import { safeInternalPath } from "@/lib/return-path";
import { ticketSlaSummary } from "@/lib/sla";
import { STATUS_LABELS } from "@/lib/types";
import { branchScope } from "@/lib/branch-scope";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const staff = user.role !== "solicitante";
  const isAdmin = user.role === "admin";
  // Técnico enxerga apenas os chamados das filiais pelas quais responde.
  const scope = branchScope(user);
  const withoutBranch = scope !== null && scope.length === 0;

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
  // Setor é filtro de administrador; equipamento vale para qualquer papel (o
  // solicitante só enxerga os próprios chamados e equipamentos).
  const sectorId = isAdmin ? Number(pick("setor", "0")) || undefined : undefined;
  const equipmentId = Number(pick("equipamento", "0")) || undefined;
  // Filial: filtro exclusivo do administrador; técnico e solicitante já têm o recorte fixo.
  const branchId = isAdmin ? Number(pick("filial", "0")) || undefined : undefined;
  // Filtros usados pelos quadros do painel (categoria, canal e solicitante).
  const categoryName = staff ? pick("categoria", "").trim() : "";
  const channelSlug = staff ? pick("canal", "").trim() : "";
  const requesterName = staff ? pick("solicitante", "").trim() : "";
  const q = pick("q", "").trim();
  const unreadOnly = pick("leitura", "todas") === "nao_vistos";
  // A equipe de TI abre chamados pelo painel; os recortes da lista não repetem o botão.
  const hideCreate =
    staff && (unreadOnly || ["em_curso", "resolvido", "cancelado"].includes(status));
  // Botão de categoria em destaque: o mesmo href do recorte escolhido.
  const activeTicketFilter = !staff
    ? `/chamados?status=${status}`
    : unreadOnly
      ? "/chamados?status=todos&leitura=nao_vistos"
      : channelSlug
        ? `/chamados?status=todos&canal=${encodeURIComponent(channelSlug)}`
        : ["em_curso", "resolvido", "cancelado"].includes(status)
          ? `/chamados?status=${status}`
          : "/chamados?status=todos";
  // Fluxo de abertura: a revisão e o formulário reaberto aparecem em modal
  // sobre a própria lista, sem trocar de tela.
  const reviewDraft = pick("rascunho", "") ? getTicketDraft(Number(pick("rascunho", ""))) : undefined;
  const editDraft = pick("editar", "") ? getTicketDraft(Number(pick("editar", ""))) : undefined;
  const openNew = pick("novo", "") === "1";
  // “Gerar chamado” de uma entrada de e-mail/Teams: a análise da IA já está
  // gravada na entrada e o modal abre preenchido para conferência e envio.
  const intakeEntryId = Number(pick("entrada", "")) || 0;
  const intakePrefill =
    staff && intakeEntryId ? readIntakePrefill(user.id, intakeEntryId) : undefined;
  const newTicketPrefill: TicketPrefill | undefined = intakePrefill
    ? {
        itemId: intakePrefill.itemId,
        subject: intakePrefill.intake.subject,
        description: intakePrefill.description,
        categoryId: intakePrefill.intake.categoryId,
        priority: intakePrefill.intake.prioritySlug,
        teamId: intakePrefill.intake.teamId,
        equipmentId: intakePrefill.intake.equipmentId,
        channel: intakePrefill.source === "teams" ? "teams" : "email",
        requesterId: intakePrefill.requester?.id ?? user.id,
        requesterName: intakePrefill.requester?.name ?? user.name,
        branchId: intakePrefill.requester?.branchId ?? intakePrefill.intake.branchId,
        note: intakePrefill.note,
        requesterOption: intakePrefill.requester
          ? {
              id: intakePrefill.requester.id,
              name: intakePrefill.requester.name,
              login: intakePrefill.requester.login,
              detail: intakePrefill.requester.sectorName,
            }
          : undefined,
        analysis: {
          engine:
            intakePrefill.intake.source === "ia"
              ? `IA (${intakePrefill.intake.provider ?? "provedor configurado"})`
              : "Regras locais de palavras-chave",
          intake: intakePrefill.intake,
        },
      }
    : undefined;
  // Fluxo iniciado na tela de rascunhos: cancelar e concluir voltam para ela.
  const returnToDrafts = pick("voltar", "") === "rascunhos";
  // Modal aberto a partir de outra tela (início, painel): o caminho de origem
  // segue na URL e o fluxo termina lá, não na lista de chamados.
  const originPath = safeInternalPath(pick("retorno", ""));
  const returnTo = returnToDrafts ? "rascunhos" : undefined;
  const closeHref = originPath ?? (returnToDrafts ? "/chamados/rascunhos" : undefined);

  const rawTickets = listTickets({
    status,
    priority,
    teamId,
    assigneeId,
    unassigned: unassignedOnly,
    sectorId,
    equipmentId,
    branchId,
    categoryName: categoryName || undefined,
    channelSlug: channelSlug || undefined,
    requesterName: requesterName || undefined,
    q: q || undefined,
    // Solicitante não tem marcação individual: o chamado deixa de ser novo
    // quando qualquer pessoa (equipe ou ele próprio) abre o detalhe.
    unreadFor: unreadOnly && staff ? user.id : undefined,
    unreadAny: unreadOnly && !staff ? true : undefined,
    requesterId: staff ? undefined : user.id,
    branchIds: scope ?? undefined,
    // O solicitante não vê os chamados que ele mesmo excluiu (ficam para a equipe).
    hideDeleted: !staff,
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
  const ticketIds = scopedTickets.map((ticket) => ticket.id);
  const seen = staff ? viewedTicketIds(user.id, ticketIds) : viewedTicketIdsAny(ticketIds);
  const tickets = scopedTickets.map((ticket) => ({ ...ticket, viewed: seen.has(ticket.id) }));

  const teams = listTeams();
  const priorities = listPriorities();
  const staffUsers = staff ? listStaff() : [];
  const requesters = staff ? listActiveRequesters() : [];
  const sectors = isAdmin ? listSectors() : [];
  const categories = staff ? listCategories() : [];
  const channels = staff ? listChannels() : [];
  // Abas por canal de entrada: cada uma abre a lista com o filtro de canal.
  const findChannel = (slug: string, pattern: RegExp) =>
    channels.find((channel) => channel.slug === slug) ??
    channels.find((channel) => pattern.test(channel.name));
  const channelTabs = [
    { label: "E-mail", channel: findChannel("email", /e-?mail/i) },
    { label: "Teams", channel: findChannel("teams", /teams/i) },
    { label: "WhatsApp", channel: findChannel("whatsapp", /whats/i) },
  ].flatMap(({ label, channel }) =>
    channel
      ? [
          {
            href: `/chamados?status=todos&canal=${encodeURIComponent(channel.slug)}`,
            label,
          },
        ]
      : [],
  );
  const equipment = staff
    ? listEquipment(scope ? { branchIds: scope } : undefined)
    : listEquipmentByUser(user.id);
  const branches = staff
    ? listBranches().filter((branch) => !scope || scope.includes(branch.id))
    : [];
  const columns = getTicketColumns(user);

  const activeCount = [
    status !== (staff ? "todos" : "abertos"),
    priority !== "todas",
    teamId,
    assigneeId,
    unassignedOnly,
    sectorId,
    equipmentId,
    branchId,
    unreadOnly,
    sla !== "todos",
    categoryName,
    channelSlug,
    requesterName,
  ].filter(Boolean).length;

  return (
    <div className="ticket-list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Chamados"
        subtitle={`${tickets.length} ${tickets.length === 1 ? "chamado encontrado" : "chamados encontrados"}`}
      />

      {withoutBranch ? (
        <div className="alert-inline alert-inline-error">
          Você ainda não é técnico responsável por nenhuma filial, então não há chamados para
          mostrar. Peça ao administrador para vincular você em Administração → Cidades e filiais.
        </div>
      ) : null}

      <TicketDraftModals
        user={user}
        reviewDraft={reviewDraft?.createdBy === user.id ? reviewDraft : undefined}
        editDraft={editDraft?.createdBy === user.id ? editDraft : undefined}
        closeHref={closeHref}
        returnTo={returnTo}
        returnPath={originPath ?? undefined}
      />
      {editDraft && editDraft.createdBy === user.id ? null : openNew ? (
        <ModalForm
          label="Novo"
          title="Novo chamado"
          description="Descreva o problema com o máximo de detalhes para agilizar o atendimento."
          defaultOpen
          hideTrigger
          closeHref={closeHref}
          pendingMessage={TICKET_PENDING}
        >
          <TicketCreateForm
            user={user}
            returnTo={returnTo}
            returnPath={originPath ?? undefined}
            prefill={newTicketPrefill}
          />
        </ModalForm>
      ) : null}

      <ListToolbar
        q={q}
        placeholder="Buscar por assunto, descrição ou número…"
        activeCount={activeCount}
        clearHref={staff ? "/chamados?status=todos" : "/chamados?status=abertos"}
        right={
          <ColumnPicker
            columns={availableColumns(user.role).map((column) => ({ key: column.key, label: column.label }))}
          />
        }
      >
        <FilterField label="Status" htmlFor="status">
          <select id="status" name="status" defaultValue={status} className={inputClass}>
            <option value="todos">Todos</option>
            <option value="em_curso">Em andamento / Aguardando resposta</option>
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
        {staff ? (
          <>
            <FilterField label="Categoria" htmlFor="categoria">
              <select id="categoria" name="categoria" defaultValue={categoryName} className={inputClass}>
                <option value="">Todas as categorias</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.name}>{category.name}</option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Canal" htmlFor="canal">
              <select id="canal" name="canal" defaultValue={channelSlug} className={inputClass}>
                <option value="">Todos os canais</option>
                {channels.map((channel) => (
                  <option key={channel.id} value={channel.slug}>{channel.name}</option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Solicitante" htmlFor="solicitante">
              <select id="solicitante" name="solicitante" defaultValue={requesterName} className={inputClass}>
                <option value="">Todos os solicitantes</option>
                {[...staffUsers, ...requesters]
                  .filter((item, index, list) => list.findIndex((other) => other.id === item.id) === index)
                  .map((person) => (
                    <option key={person.id} value={person.name}>{person.name}</option>
                  ))}
              </select>
            </FilterField>
          </>
        ) : null}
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
        {isAdmin ? (
          <FilterField label="Filial" htmlFor="filial">
            <select id="filial" name="filial" defaultValue={String(branchId ?? 0)} className={inputClass}>
              <option value="0">Todas as filiais</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}{branch.city_name ? ` · ${branch.city_name}` : ""}
                </option>
              ))}
            </select>
          </FilterField>
        ) : null}
        {isAdmin ? (
          <FilterField label="Setor" htmlFor="setor">
            <select id="setor" name="setor" defaultValue={String(sectorId ?? 0)} className={inputClass}>
              <option value="0">Todos os setores</option>
              {sectors.map((sector) => (
                <option key={sector.id} value={sector.id}>{sector.name}</option>
              ))}
            </select>
          </FilterField>
        ) : null}
      </ListToolbar>

      <SectionPanel
        active={activeTicketFilter}
        variant="tabs"
        rightDivider
        right={
          hideCreate ? null : (
            <ModalForm
              label="Novo"
              title="Novo chamado"
              description="Descreva o problema com o máximo de detalhes para agilizar o atendimento."
              variant="primary"
              closeHref={closeHref}
              pendingMessage={TICKET_PENDING}
            >
              <TicketCreateForm user={user} />
            </ModalForm>
          )
        }
        items={
          staff
            ? [
                { href: "/chamados?status=todos", label: "Todos" },
                { href: "/chamados?status=todos&leitura=nao_vistos", label: "Não lidos" },
                {
                  href: "/chamados?status=em_curso",
                  label: "Em andamento / Aguardando resposta",
                },
                { href: "/chamados?status=resolvido", label: "Resolvidos" },
                ...channelTabs,
                { href: "/chamados?status=cancelado", label: "Cancelados" },
              ]
            : [
                { href: "/chamados?status=abertos", label: "Ativos" },
                { href: "/chamados?status=encerrados", label: "Encerrados" },
                { href: "/chamados?status=todos", label: "Todos" },
              ]
        }
      />

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Chamados"
          hint="Lista com busca, filtros e as colunas que você escolher."
          count={`${tickets.length} ${tickets.length === 1 ? "chamado" : "chamados"}`}
        />
        {tickets.length ? (
          <TicketTable tickets={tickets} columns={columns} fill role={user.role} userId={user.id} />
        ) : (
          <EmptyState
            title="Nenhum chamado encontrado"
            description="Ajuste os filtros ou abra um novo chamado para começar."
            action={
              hideCreate ? undefined : (
                <ModalForm
                  label="Novo"
                  title="Novo chamado"
                  description="Descreva o problema com o máximo de detalhes para agilizar o atendimento."
                  closeHref={closeHref}
                  pendingMessage={TICKET_PENDING}
                >
                  <TicketCreateForm user={user} returnTo={returnTo} />
                </ModalForm>
              )
            }
          />
        )}
      </Card>
    </div>
  );
}
