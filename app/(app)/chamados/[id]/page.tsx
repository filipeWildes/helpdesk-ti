import { notFound, redirect } from "next/navigation";
import {
  addMessageAction,
  claimTicketAction,
  deleteTicketAction,
  finalizeTicketAction,
  updateOwnTicketAction,
  updateTicketAction,
} from "@/lib/actions";
import { canSeeTicket, requireUser } from "@/lib/auth";
import { branchScope, canAccessBranch } from "@/lib/branch-scope";
import {
  getTicket,
  listBranches,
  listCategories,
  listEquipment,
  listEquipmentByUser,
  listEvents,
  listMessages,
  listPriorities,
  listSectors,
  listStaff,
  listTeams,
  listUsers,
  listTicketAttachments,
  listTicketFieldValues,
  listTimeline,
  optionName,
} from "@/lib/queries";
import { resolutionSla, responseSla, ticketSlaSummary } from "@/lib/sla";
import {
  OPEN_STATUSES,
  ROLE_LABELS,
  STATUS_LABELS,
  attachmentKind,
  formatDateTime,
  formatFileSize,
  formatRelative,
  ticketCode,
  uploadPublicPath,
} from "@/lib/types";
import { Icon } from "@/components/icons";
import { BackLink } from "@/components/back-link";
import { describeEvent } from "@/lib/timeline";
import {
  Card,
  RoleBadge,
  SlaBadge,
  StatusBadge,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  buttonSuccess,
  inputClass,
  labelClass,
} from "@/components/ui";
import { PriorityBadge } from "@/components/priority-badge";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import { MarkTicketViewed } from "@/components/mark-ticket-viewed";
import { UserPicker } from "@/components/user-picker";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default async function TicketDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const query = await searchParams;
  const error = typeof query.erro === "string" ? query.erro : null;
  const ok = typeof query.ok === "string" ? query.ok : null;
  const isNew = query.novo === "1";
  // A lista de chamados abre a edição das propriedades direto na URL (?editar=1).
  const editRequested = query.editar === "1";
  const ticketId = Number(id);
  if (!Number.isFinite(ticketId)) notFound();

  const ticket = getTicket(ticketId);
  if (!ticket) notFound();
  if (!canSeeTicket(user, ticket)) redirect("/chamados");
  // Técnico só abre chamados das filiais pelas quais responde.
  if (!canAccessBranch(user, ticket.branch_id)) redirect("/chamados");
  // Chamado excluído: fica na caixa de quem o excluiu; o administrador vê a de todos.
  if (ticket.deleted_by_requester) {
    const owner = user.role === "admin" || ticket.deleted_by === user.id;
    if (!owner) redirect("/chamados");
  }

  const isAdmin = user.role === "admin";
  const staff = user.role !== "solicitante";
  const canEditProperties =
    isAdmin || (user.role === "agente" && ticket.assignee_id === user.id);
  const canAssume = user.role === "agente" && !ticket.assignee_id;
  const messages = listMessages(ticket.id, staff);
  const events = isAdmin ? listEvents(ticket.id) : [];
  // Quem não vê SLA acompanha o andamento: datas e horas de respostas e mudanças.
  const timeline = isAdmin ? [] : listTimeline(ticket.id, staff);
  const customValues = listTicketFieldValues(ticket.id);
  const attachments = listTicketAttachments(ticket.id);
  const teams = listTeams();
  const staffUsers = staff ? listStaff() : [];
  // Somente o administrador troca o solicitante; a busca cobre todos os usuários ativos.
  const requesterOptions = isAdmin
    ? listUsers()
        .filter((person) => person.active === 1 || person.id === ticket.requester_id)
        .map((person) => ({
          id: person.id,
          name: person.name,
          login: person.login,
          detail: person.sector_name ?? ROLE_LABELS[person.role],
        }))
    : [];
  // Delegar o atendimento também usa a busca por nome/login.
  const assigneeOptions = staffUsers.map((agent) => ({
    id: agent.id,
    name: agent.name,
    login: agent.login,
    detail: agent.sector_name || ROLE_LABELS[agent.role],
  }));
  // O solicitante só enxerga os equipamentos dele (e os sem responsável); o
  // técnico, os das filiais pelas quais responde.
  const ticketScope = branchScope(user);
  const equipmentOptions = staff
    ? listEquipment(ticketScope ? { branchIds: ticketScope } : undefined)
    : listEquipmentByUser(user.id);
  const sectorOptions = listSectors();
  const branches = listBranches();
  const categories = listCategories();
  const canFinalize =
    canEditProperties && ticket.status !== "excluido" && ticket.status !== "cancelado";
  const canEditOwn =
    !staff && ticket.requester_id === user.id && OPEN_STATUSES.includes(ticket.status);

  const summary = ticketSlaSummary(ticket);
  const responseState = responseSla(ticket);
  const resolutionState = resolutionSla(ticket);
  const slaLabel: Record<string, string> = {
    met: "Cumprido",
    breached: "Violado",
    risk: "Em risco",
    pending: "No prazo",
    none: "Sem SLA",
  };

  // Modal de edição do solicitante: fica em Ações do chamado e, na tela de
  // chamado recém-criado (sem coluna lateral), no cabeçalho da descrição.
  function renderEditOwnModal(triggerClassName: string) {
    if (!canEditOwn || !ticket) return null;
    return (
      <ModalForm
        label="Editar chamado"
        title="Editar chamado"
        description="Ajuste o título, a descrição e o enquadramento enquanto o chamado estiver ativo."
        icon="editar"
        variant="secondary"
        triggerClassName={triggerClassName}
      >
        <form action={updateOwnTicketAction} className="space-y-3">
          <input type="hidden" name="ticket_id" value={ticket.id} />
          <input type="hidden" name="novo" value={isNew ? "1" : "0"} />
          <div>
            <label className={labelClass} htmlFor="own-subject">
              Título
            </label>
            <input
              id="own-subject"
              name="subject"
              required
              minLength={5}
              maxLength={120}
              defaultValue={ticket.subject}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="own-description">
              Descrição
            </label>
            <textarea
              id="own-description"
              name="description"
              required
              minLength={10}
              rows={7}
              defaultValue={ticket.description}
              className={`${inputClass} resize-y`}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="own-category">
                Categoria
              </label>
              <select
                id="own-category"
                name="category_id"
                defaultValue={String(ticket.category_id ?? 0)}
                className={inputClass}
              >
                <option value="0">Não classificada</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="own-priority">
                Prioridade
              </label>
              <select
                id="own-priority"
                name="priority"
                defaultValue={ticket.priority}
                className={inputClass}
              >
                {listPriorities().map((option) => (
                  <option key={option.id} value={option.slug}>
                    {option.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="own-equipment">
                Equipamento
              </label>
              <select
                id="own-equipment"
                name="equipment_id"
                defaultValue={String(ticket.equipment_id ?? 0)}
                className={inputClass}
              >
                <option value="0">Sem equipamento</option>
                {ticket.equipment_id &&
                !equipmentOptions.some((item) => item.id === ticket.equipment_id) ? (
                  <option value={ticket.equipment_id}>
                    {ticket.equipment_name ?? "Equipamento atual"}
                  </option>
                ) : null}
                {equipmentOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.asset_tag ? ` · ${item.asset_tag}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="own-sector">
                Setor
              </label>
              <select
                id="own-sector"
                name="sector_id"
                defaultValue={String(ticket.sector_id ?? 0)}
                className={inputClass}
              >
                <option value="0">Não informado</option>
                {sectorOptions.map((sector) => (
                  <option key={sector.id} value={sector.id}>
                    {sector.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="own-branch">
                Filial
              </label>
              <select
                id="own-branch"
                name="branch_id"
                defaultValue={String(ticket.branch_id ?? 0)}
                className={inputClass}
              >
                <option value="0">Não informada</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.city_name} · {branch.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <ModalCancel />
            <button type="submit" className={buttonPrimary}>
              <Icon name="check" className="h-4 w-4" />
              Salvar alterações
            </button>
          </div>
        </form>
      </ModalForm>
    );
  }

  return (
    <>
      <MarkTicketViewed ticketId={ticket.id} />
      <div className="w-full">
      <div className="mb-4">
        <BackLink
          fallback="/chamados"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-500"
        >
          <Icon name="voltar" className="h-4 w-4" />
          Voltar
        </BackLink>
      </div>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-slate-400">
              {ticketCode(ticket.id)}
            </span>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            {isAdmin ? <SlaBadge state={summary.state} label={`SLA: ${summary.label}`} /> : null}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {ticket.subject}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Aberto por {ticket.requester_name} · {formatDateTime(ticket.created_at)} · via{" "}
            {optionName("canal", ticket.channel)}
          </p>
        </div>
      </div>

      {ticket.deleted_by_requester ? (
        <div className="alert-inline alert-inline-info">
          Chamado excluído em {formatDateTime(ticket.deleted_at)}, pelo solicitante ou pela equipe.
          O registro permanece no banco como excluído, com mensagens, anexos e histórico
          preservados, e pode ser restaurado em “Chamados excluídos”.
        </div>
      ) : null}

      {error ? (
        <div className="alert-inline alert-inline-error">
          {error === "assumir"
            ? "Assuma o chamado antes de alterar as propriedades do atendimento."
            : error === "assumido"
              ? "Este chamado já foi assumido por outro técnico."
              : error === "delegar"
                ? "Escolha um técnico ou administrador ativo para delegar o atendimento."
                : error === "dados"
                  ? "Informe um título com pelo menos 5 caracteres e uma descrição com pelo menos 10 caracteres."
                  : error === "encerrado"
                    ? "Este chamado já foi encerrado e não pode mais ser editado."
                    : error === "permissao"
                      ? "Este chamado pertence a uma filial que não está sob sua responsabilidade."
                      : error === "solicitante"
                        ? "Escolha um usuário ativo para ser o solicitante do chamado."
                      : "Não foi possível concluir a operação."}
        </div>
      ) : null}

      <div className={isNew ? "space-y-6" : "grid gap-6 lg:grid-cols-4"}>
        <div className={isNew ? "space-y-6" : "space-y-6 lg:col-span-3"}>
          {ok === "assumido" ? (
            <div className="alert-inline alert-inline-success">
              Chamado assumido. Agora você pode alterar as propriedades do atendimento.
            </div>
          ) : null}
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Descrição
              </h2>
              {isNew ? renderEditOwnModal("px-3 py-1.5 text-xs") : null}
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {ticket.description}
            </p>
            {attachments.length ? (
              <div className="mt-5 border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Anexos ({attachments.length})
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {attachments.map((attachment) => {
                    const href = uploadPublicPath(attachment.stored_name);
                    const kind = attachmentKind(attachment.mime_type);
                    return (
                      <div
                        key={attachment.id}
                        className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                      >
                        {kind === "image" ? (
                          <a href={href} target="_blank" rel="noreferrer">
                            <img
                              src={href}
                              alt={attachment.file_name}
                              className="h-36 w-full bg-slate-100 object-cover"
                            />
                          </a>
                        ) : kind === "video" ? (
                          <video src={href} controls className="h-36 w-full bg-slate-900 object-contain" />
                        ) : (
                          <div className="grid h-20 place-items-center bg-slate-100 text-slate-400">
                            <Icon name="relatorio" className="h-7 w-7" />
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2 px-3 py-2">
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate text-xs font-medium text-indigo-600 hover:text-indigo-500"
                          >
                            {attachment.file_name}
                          </a>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {formatFileSize(attachment.size)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </Card>

          <Card id="timeline" className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="font-semibold text-slate-900">Conversa</h2>
                <p className="text-xs text-slate-500">
                  {messages.length} {messages.length === 1 ? "interação" : "interações"}
                  {staff ? " · inclui notas internas" : ""}
                </p>
              </div>
            </div>

            <div className="space-y-4 px-5 py-5">
              {messages.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Nenhuma interação ainda. Responda abaixo para iniciar o atendimento.
                </p>
              ) : (
                messages.map((message) => (
                  <article
                    key={message.id}
                    className={`rounded-xl border p-4 ${
                      message.internal
                        ? "border-amber-200 bg-amber-50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <header className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-800 text-[10px] font-semibold text-white">
                        {initials(message.author_name)}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {message.author_name}
                      </span>
                      <RoleBadge role={message.author_role} />
                      {message.internal ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
                          Nota interna
                        </span>
                      ) : null}
                      <span className="ml-auto">{formatDateTime(message.created_at)}</span>
                    </header>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {message.body}
                    </p>
                  </article>
                ))
              )}
            </div>

            <form
              action={addMessageAction}
              className="border-t border-slate-200 bg-slate-50 px-5 py-4"
            >
              <input type="hidden" name="ticket_id" value={ticket.id} />
              <input type="hidden" name="novo" value={isNew ? "1" : "0"} />
              <label className={labelClass} htmlFor="body">
                {staff ? "Responder ou registrar nota" : "Escrever mensagem"}
              </label>
              <textarea
                id="body"
                name="body"
                required
                rows={4}
                placeholder={
                  staff
                    ? "Descreva o andamento, a solução ou registre uma observação interna."
                    : "Descreva o que mais aconteceu ou responda ao técnico."
                }
                className={`${inputClass} resize-y`}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                {staff ? (
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      name="internal"
                      value="1"
                      className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    Nota interna (não visível ao solicitante)
                  </label>
                ) : (
                  <span />
                )}
                <button type="submit" className={buttonPrimary}>
                  <Icon name="seta" className="h-4 w-4" />
                  Enviar
                </button>
              </div>
            </form>
          </Card>

          {isAdmin && events.length ? (
            <Card className="p-6">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Histórico de alterações
              </h2>
              <ol className="mt-4 space-y-3">
                {events.map((event) => (
                  <li key={event.id} className="flex gap-3 text-sm">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
                    <div className="min-w-0">
                      <p className="text-slate-700">
                        {describeEvent(event.kind, event.detail)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(event.created_at)} · {event.actor_name ?? "Sistema"} ·{" "}
                        {formatRelative(event.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          ) : null}
        </div>

        {isNew ? null : (
        <aside className="space-y-6">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">Ações do chamado</h2>
            <p className="mt-1 text-xs text-slate-500">
              Assuma o atendimento para liberar a edição das propriedades.
            </p>

            <div className="mt-3 flex flex-col gap-2">
              {canAssume ? (
                <ConfirmAction
                  action={claimTicketAction}
                  fields={{ ticket_id: ticket.id }}
                  title="Assumir chamado"
                  description={ticket.subject}
                  label="Assumir chamado"
                  confirmLabel="Assumir chamado"
                  icon="usuarios"
                  tone="primary"
                  variant="primary"
                  triggerClassName="w-full"
                  warning="Ao assumir, você se torna o responsável pelo atendimento e poderá alterar as propriedades do chamado."
                />
              ) : null}

              {canEditProperties ? (
                <ModalForm
                  label="Editar propriedades"
                  title="Propriedades do chamado"
                  description={ticket.subject}
                  icon="editar"
                  variant="secondary"
                  triggerClassName="w-full"
                  defaultOpen={editRequested}
                >
                  <form action={updateTicketAction} className="space-y-3">
                    <input type="hidden" name="ticket_id" value={ticket.id} />
                    {isAdmin ? (
                      <UserPicker
                        name="requester_id"
                        label="Solicitante"
                        hint="Digite o nome ou o login e escolha o usuário. Somente o administrador altera o solicitante."
                        options={requesterOptions}
                        defaultValue={ticket.requester_id}
                      />
                    ) : null}
                    <div>
                      <label className={labelClass} htmlFor="status">
                        Status
                      </label>
                      <select
                        id="status"
                        name="status"
                        defaultValue={ticket.status}
                        className={inputClass}
                      >
                        {Object.entries(STATUS_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="priority">
                        Prioridade
                      </label>
                      <select
                        id="priority"
                        name="priority"
                        defaultValue={ticket.priority}
                        className={inputClass}
                      >
                        {listPriorities().map((option) => (
                          <option key={option.id} value={option.slug}>
                            {option.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="category_id">
                        Categoria
                      </label>
                      <select
                        id="category_id"
                        name="category_id"
                        defaultValue={String(ticket.category_id ?? 0)}
                        className={inputClass}
                      >
                        <option value="0">Não classificada</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="team_id">
                        Fila
                      </label>
                      <select
                        id="team_id"
                        name="team_id"
                        defaultValue={String(ticket.team_id ?? 0)}
                        className={inputClass}
                      >
                        <option value="0">Sem fila</option>
                        {teams.map((team) => (
                          <option key={team.id} value={team.id}>
                            {team.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="branch_id">
                        Filial
                      </label>
                      <select
                        id="branch_id"
                        name="branch_id"
                        defaultValue={String(ticket.branch_id ?? 0)}
                        className={inputClass}
                      >
                        <option value="0">Não informada</option>
                        {branches.map((branch) => (
                          <option key={branch.id} value={branch.id}>
                            {branch.city_name} · {branch.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {isAdmin ? (
                      <UserPicker
                        name="assignee_id"
                        label="Responsável"
                        hint="Somente administradores podem delegar o atendimento."
                        options={assigneeOptions}
                        defaultValue={ticket.assignee_id ?? null}
                        allowClear
                        clearLabel="Não atribuído"
                      />
                    ) : null}
                    <div>
                      <label className={labelClass} htmlFor="equipment_id">
                        Equipamento
                      </label>
                      <select
                        id="equipment_id"
                        name="equipment_id"
                        defaultValue={String(ticket.equipment_id ?? 0)}
                        className={inputClass}
                      >
                        <option value="0">Sem equipamento</option>
                        {equipmentOptions.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                            {item.asset_tag ? ` · ${item.asset_tag}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="sector_id">
                        Setor
                      </label>
                      <select
                        id="sector_id"
                        name="sector_id"
                        defaultValue={String(ticket.sector_id ?? 0)}
                        className={inputClass}
                      >
                        <option value="0">Não informado</option>
                        {sectorOptions.map((sector) => (
                          <option key={sector.id} value={sector.id}>
                            {sector.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <ModalCancel />
                      <button type="submit" className={buttonPrimary}>
                        <Icon name="check" className="h-4 w-4" />
                        Salvar alterações
                      </button>
                    </div>
                  </form>
                </ModalForm>
              ) : null}

              {renderEditOwnModal("w-full")}

              <ModalForm
                label="Detalhes"
                title="Detalhes do chamado"
                description={ticket.subject}
                icon="relatorio"
                variant="secondary"
                triggerClassName="w-full"
              >
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Solicitante
                    </dt>
                    <dd className="text-slate-700">{ticket.requester_name}</dd>
                    <dd className="text-xs text-slate-500">{ticket.requester_email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Fila
                    </dt>
                    <dd className="text-slate-700">{ticket.team_name ?? "Sem fila"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Categoria
                    </dt>
                    <dd className="text-slate-700">{ticket.category_name ?? "Não classificada"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Responsável
                    </dt>
                    <dd className="text-slate-700">
                      {ticket.assignee_name ?? "Aguardando atribuição"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Setor
                    </dt>
                    <dd className="text-slate-700">{ticket.sector_name ?? "Não informado"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Filial
                    </dt>
                    <dd className="text-slate-700">{ticket.branch_name ?? "Não informada"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Equipamento
                    </dt>
                    <dd className="text-slate-700">
                      {ticket.equipment_name ?? "Não relacionado"}
                    </dd>
                    {ticket.equipment_asset_tag ? (
                      <dd className="text-xs text-slate-500">
                        Patrimônio {ticket.equipment_asset_tag}
                      </dd>
                    ) : null}
                  </div>
                  {customValues.map((item) => (
                    <div key={item.label}>
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        {item.label}
                      </dt>
                      <dd className="whitespace-pre-line text-slate-700">{item.value}</dd>
                    </div>
                  ))}
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Origem
                    </dt>
                    <dd className="text-slate-700">
                      {ticket.requester_host || "Não registrada"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Última atualização
                    </dt>
                    <dd className="text-slate-700">{formatDateTime(ticket.updated_at)}</dd>
                  </div>
                </dl>
              </ModalForm>

              <ModalForm
                label="Andamento"
                title="Andamento do chamado"
                description={ticket.subject}
                icon="filas"
                variant="secondary"
                triggerClassName="w-full"
              >
                {isAdmin ? (
                  events.length ? (
                    <ol className="space-y-3">
                      {events.map((event) => (
                        <li key={event.id} className="flex gap-3 text-sm">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
                          <div className="min-w-0">
                            <p className="text-slate-700">
                              {describeEvent(event.kind, event.detail)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatDateTime(event.created_at)} ·{" "}
                              {event.actor_name ?? "Sistema"} ·{" "}
                              {formatRelative(event.created_at)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-slate-500">Sem movimentações registradas.</p>
                  )
                ) : timeline.length ? (
                  <ol className="space-y-3">
                    {timeline.map((entry, index) => (
                      <li key={`${entry.at}-${index}`} className="flex gap-3 text-sm">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-300" />
                        <div className="min-w-0">
                          <p className="text-slate-700">{entry.title}</p>
                          <p className="text-xs text-slate-500">
                            {formatDateTime(entry.at)}
                            {entry.actor ? ` · ${entry.actor}` : ""}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-slate-500">Sem movimentações registradas.</p>
                )}
              </ModalForm>

              {canFinalize ? (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Finalizar chamado
                  </p>
                  {/* Excluir (mover para a lixeira) continua sendo ação do administrador. */}
                  {isAdmin ? (
                    <ConfirmAction
                      action={deleteTicketAction}
                      fields={{ ticket_id: ticket.id }}
                      title="Excluir chamado"
                      description={ticket.subject}
                      label="Excluir"
                      confirmLabel="Excluir chamado"
                      icon="excluir"
                      tone="danger"
                      triggerClass={`${buttonDanger} w-full`}
                      warning="O chamado sai das listas e vai para a Lixeira, onde pode ser restaurado. Mensagens, anexos e histórico são preservados."
                    />
                  ) : null}
                  <ConfirmAction
                    action={finalizeTicketAction}
                    fields={{ ticket_id: ticket.id, status: "cancelado" }}
                    title="Cancelar chamado"
                    description={ticket.subject}
                    label="Cancelado"
                    confirmLabel="Cancelar chamado"
                    icon="fechar"
                    tone="primary"
                    triggerClass={`${buttonSecondary} w-full`}
                    warning="O chamado é encerrado como cancelado, para casos duplicados, sem procedência ou desistência."
                  />
                  <ConfirmAction
                    action={finalizeTicketAction}
                    fields={{ ticket_id: ticket.id, status: "resolvido" }}
                    title="Finalizar como resolvido"
                    description={ticket.subject}
                    label="Resolvido"
                    confirmLabel="Finalizar como resolvido"
                    icon="check"
                    tone="success"
                    triggerClass={`${buttonSuccess} w-full`}
                    warning="O chamado é encerrado como resolvido e fica no histórico como concluído."
                  />
                </div>
              ) : null}

              {/* Solicitante cancela o próprio chamado em vez de excluí-lo. */}
              {!staff && ticket.requester_id === user.id && OPEN_STATUSES.includes(ticket.status) ? (
                <ConfirmAction
                  action={finalizeTicketAction}
                  fields={{ ticket_id: ticket.id, status: "cancelado" }}
                  title="Cancelar chamado"
                  description={ticket.subject}
                  label="Cancelar chamado"
                  confirmLabel="Cancelar chamado"
                  icon="fechar"
                  tone="primary"
                  variant="secondary"
                  triggerClassName="w-full"
                  warning="O chamado é encerrado como cancelado e continua no seu histórico. Para tratar o mesmo assunto depois, abra um novo chamado."
                />
              ) : null}
            </div>
          </Card>

          {isAdmin ? (
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-slate-900">SLA</h2>
              <dl className="mt-3 space-y-3 text-sm">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Primeira resposta
                  </dt>
                  <dd className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-slate-700">{formatDateTime(ticket.due_response_at)}</span>
                    <SlaBadge state={responseState} label={slaLabel[responseState]} />
                  </dd>
                  <dd className="text-xs text-slate-500">
                    {ticket.first_response_at
                      ? `Respondido em ${formatDateTime(ticket.first_response_at)}`
                      : "Ainda sem resposta"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Solução
                  </dt>
                  <dd className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-slate-700">
                      {formatDateTime(ticket.due_resolution_at)}
                    </span>
                    <SlaBadge state={resolutionState} label={slaLabel[resolutionState]} />
                  </dd>
                  <dd className="text-xs text-slate-500">
                    {ticket.resolved_at
                      ? `Resolvido em ${formatDateTime(ticket.resolved_at)}`
                      : "Em andamento"}
                  </dd>
                </div>
              </dl>
            </Card>
          ) : null}
        </aside>
        )}
      </div>
      </div>
    </>
  );
}
