"use server";

import type { DatabaseSync } from "node:sqlite";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSession, destroySession, getCurrentUser, requireAdmin, requireUser } from "./auth";
import { getDb, hashPassword, verifyPassword } from "./db";
import {
  findFormOption,
  getDashboardLayout,
  getTicket,
  listChannels,
  listEquipment,
  listEquipmentByUser,
  listFormFields,
  listPriorities,
  markTicketViewed,
  optionName,
} from "./queries";
import { availableColumns } from "./ticket-columns";
import {
  DASHBOARD_SCOPES,
  type DashboardScope,
  type DashboardSection,
} from "./dashboard";
import { logActivity } from "./activity";
import { removeUpload, saveAttachments, savePhoto } from "./uploads";
import {
  createTicketDraft,
  deleteTicketDraft,
  deleteUserDrafts,
  getTicketDraft,
} from "./ticket-drafts";
import { classifyTicketText, describeIntake } from "./ticket-intake";
import { AI_TRIAGE_SETTING, setSetting } from "./settings";
import {
  EQUIPMENT_STATUSES,
  EQUIPMENT_TYPES,
  OPEN_STATUSES,
  OTHER_EQUIPMENT_TYPES,
  FORM_FIELD_TYPES,
  MOVEMENT_KINDS,
  PRINTER_KINDS,
  STATUS_LABELS,
  ticketCode,
  SUPPLY_CATEGORIES,
  SUPPLY_UNITS,
  type FormFieldRow,
  type FormOption,
  type Role,
  type TeamRow,
  type TicketStatus,
  type UserRow,
} from "./types";

interface LoginState {
  error?: string;
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const login = normalizeLogin(String(formData.get("login") ?? ""));
  const password = String(formData.get("password") ?? "");

  const user = getDb()
    .prepare("SELECT * FROM users WHERE lower(login) = ? AND active = 1")
    .get(login) as (UserRow & { password_hash: string }) | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    return { error: "Usuário ou senha inválidos." };
  }

  await createSession(user.id);
  logActivity({
    kind: "sessao",
    action: "Login",
    summary: `${user.name} entrou no sistema`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) {
    logActivity({
      kind: "sessao",
      action: "Logout",
      summary: `${user.name} saiu do sistema`,
      actorId: user.id,
      actorName: user.name,
      userId: user.id,
      userName: user.name,
    });
  }
  await destroySession();
  redirect("/login");
}

function refreshTicketViews(ticketId: number) {
  revalidatePath("/");
  revalidatePath("/chamados");
  revalidatePath(`/chamados/${ticketId}`);
}

export async function markTicketViewedAction(ticketId: number): Promise<void> {
  const user = await requireUser();
  // Só técnicos e administradores removem o status de não visualizado.
  if (user.role === "solicitante") return;
  const ticket = getTicket(Number(ticketId));
  if (!ticket) return;
  const firstRead = markTicketViewed(user.id, ticket.id);
  if (!firstRead) return;

  logActivity({
    kind: "chamado",
    action: "Leitura de chamado",
    summary: `${user.name} leu o chamado ${ticketCode(ticket.id)}: ${ticket.subject}`,
    detail: `Chamado marcado como visualizado pela leitura de ${user.name}.`,
    actorId: user.id,
    actorName: user.name,
    ticketId: ticket.id,
  });

  revalidatePath("/chamados");
  revalidatePath("/chamados/painel");
  revalidatePath(`/chamados/${ticket.id}`);
  revalidatePath("/", "layout");
}

export async function createTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const staff = user.role === "admin" || user.role === "agente";
  const db = getDb();

  const typedSubject = String(formData.get("subject") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const priorities = listPriorities();
  const channels = listChannels();
  const channel = findFormOption("canal", String(formData.get("channel") ?? "")) ?? channels[0];

  if (!channel) redirect("/chamados/novo?erro=config");
  if (description.length < 10) redirect("/chamados/novo?erro=dados");

  // O solicitante pode digitar só o relato: título, categoria, criticidade,
  // prioridade, fila e equipamento são enquadrados a partir do texto.
  const allowedEquipment = staff ? listEquipment() : listEquipmentByUser(user.id);
  const intake = await classifyTicketText(description, { equipment: allowedEquipment });
  const subject = (typedSubject.length >= 5 ? typedSubject : intake.subject).slice(0, 120);
  if (subject.length < 5) redirect("/chamados/novo?erro=dados");

  const priority =
    findFormOption("prioridade", String(formData.get("priority") ?? "")) ??
    findFormOption("prioridade", intake.prioritySlug) ??
    findFormOption("prioridade", "media") ??
    priorities[0];
  if (!priority) redirect("/chamados/novo?erro=config");

  const requestedCategoryId = Number(formData.get("category_id") ?? 0) || null;
  const requestedSector = Number(formData.get("sector_id") ?? 0) || null;

  // Campos personalizados: guarda valores e exige os marcados como obrigatórios.
  const customFields = listFormFields(false).filter((field) => !field.system);
  for (const field of customFields) {
    const value = String(formData.get(field.field_key) ?? "").trim();
    if (field.required && !value) redirect("/chamados/novo?erro=campos");
  }

  let requesterId = user.id;
  if (staff) {
    const chosen = Number(formData.get("requester_id") ?? 0);
    if (chosen) requesterId = chosen;
  }

  const category = requestedCategoryId
    ? (db.prepare("SELECT id, name FROM categories WHERE id = ?").get(requestedCategoryId) as
        | { id: number; name: string }
        | undefined)
    : undefined;
  // Sem escolha manual, aplica o enquadramento automático; a equipe revisa depois.
  const finalCategoryId = category?.id ?? intake.categoryId;

  // Setor vem do cadastro do solicitante; a equipe de TI pode apontar outro setor.
  const requester = db
    .prepare("SELECT name, sector_id FROM users WHERE id = ?")
    .get(requesterId) as { name: string; sector_id: number | null } | undefined;
  let sectorId: number | null = null;
  if (staff && requestedSector) {
    const sector = db.prepare("SELECT id FROM sectors WHERE id = ?").get(requestedSector);
    if (sector) sectorId = requestedSector;
  }
  if (!sectorId) sectorId = requester?.sector_id ?? null;

  // Equipamento precisa existir; solicitante vincula o próprio ou um item sem responsável.
  const resolveEquipment = (id: number) => {
    if (!id) return undefined;
    const row = db
      .prepare("SELECT id, name, user_id FROM equipment WHERE id = ?")
      .get(id) as { id: number; name: string; user_id: number | null } | undefined;
    if (!row) return undefined;
    return staff || row.user_id === user.id || row.user_id === null ? row : undefined;
  };

  const rawEquipment = String(formData.get("equipment_id") ?? "").trim();
  const requestedEquipment = rawEquipment && rawEquipment !== "0" ? Number(rawEquipment) : 0;
  // “Automático” (vazio) usa o equipamento citado no relato; "0" remove o vínculo.
  const equipment =
    resolveEquipment(requestedEquipment) ??
    (rawEquipment === "0" ? undefined : resolveEquipment(intake.equipmentId ?? 0));
  const equipmentId = equipment?.id ?? null;
  const equipmentName = equipment?.name ?? "";

  // Fila: vazio em “Automático” usa a sugestão; "0" mantém o chamado sem fila.
  const rawTeam = String(formData.get("team_id") ?? "").trim();
  const requestedTeam = rawTeam && rawTeam !== "0" ? Number(rawTeam) : 0;
  const findTeam = (id: number | null | undefined) =>
    id
      ? (db.prepare("SELECT * FROM teams WHERE id = ?").get(id) as TeamRow | undefined)
      : undefined;
  const team = staff
    ? rawTeam === "0"
      ? undefined
      : requestedTeam
        ? findTeam(requestedTeam)
        : findTeam(intake.teamId)
    : findTeam(intake.teamId);
  const teamId = team?.id ?? null;

  const requesterName = requester?.name ?? user.name;
  const sectorName = sectorId
    ? ((
        db.prepare("SELECT name FROM sectors WHERE id = ?").get(sectorId) as
          | { name: string }
          | undefined
      )?.name ?? "")
    : "";
  const categoryName = finalCategoryId
    ? ((
        db.prepare("SELECT name FROM categories WHERE id = ?").get(finalCategoryId) as
          | { name: string }
          | undefined
      )?.name ?? intake.categoryName)
    : intake.categoryName;
  const customValues = customFields
    .map((field) => ({
      fieldId: field.id,
      value: String(formData.get(field.field_key) ?? "").trim(),
    }))
    .filter((item) => item.value.length > 0);

  // O chamado fica como rascunho: só entra na fila depois que o solicitante
  // confere o resumo e clica em “Enviar chamado” na tela de revisão.
  const attachments = await saveAttachments(formData.getAll("attachments"));
  deleteUserDrafts(user.id);
  const draftId = createTicketDraft({
    createdBy: user.id,
    requesterId,
    payload: {
      subject,
      description,
      priority: priority.slug,
      channel: channel.slug,
      requesterId,
      requesterName,
      teamId,
      teamName: team?.name ?? "Sem fila",
      categoryId: finalCategoryId,
      categoryName,
      equipmentId,
      equipmentName,
      sectorId,
      sectorName,
      createdDetail: `${team?.name ?? "Sem fila"} · ${describeIntake(intake)}${
        intake.reasons.length ? ` · ${intake.reasons.slice(0, 2).join(" ")}` : ""
      }`,
      customValues,
    },
    attachments,
  });

  revalidatePath("/chamados/novo");
  redirect(`/chamados/novo?rascunho=${draftId}`);
}

/** Confirma a revisão: cria o chamado, copia os anexos e envia para a fila. */
export async function confirmTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const draftId = Number(formData.get("draft_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (!draft || draft.createdBy !== user.id) redirect("/chamados");

  const payload = draft.payload;
  const db = getDb();
  const priorityOptions = listPriorities();
  const priority =
    priorityOptions.find((item) => item.slug === payload.priority) ?? priorityOptions[0];
  const channel = findFormOption("canal", payload.channel) ?? listChannels()[0];
  if (!priority || !channel) redirect(`/chamados/novo?rascunho=${draft.id}&erro=config`);

  const now = new Date();
  const createdAt = now.toISOString();
  const priorityFactor = priority.factor || 1;
  const team = payload.teamId
    ? (db.prepare("SELECT * FROM teams WHERE id = ?").get(payload.teamId) as TeamRow | undefined)
    : undefined;
  const dueResponseAt = team
    ? new Date(now.getTime() + team.response_minutes * priorityFactor * 60_000).toISOString()
    : null;
  const dueResolutionAt = team
    ? new Date(now.getTime() + team.resolution_minutes * priorityFactor * 60_000).toISOString()
    : null;

  const result = db
    .prepare(
      `INSERT INTO tickets (
         subject, description, status, priority, channel, requester_id, assignee_id,
         team_id, category_id, equipment_id, sector_id, created_at, updated_at,
         due_response_at, due_resolution_at
       ) VALUES (?, ?, 'aberto', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      payload.subject,
      payload.description,
      priority.slug,
      channel.slug,
      payload.requesterId,
      payload.teamId,
      payload.categoryId,
      payload.equipmentId,
      payload.sectorId,
      createdAt,
      createdAt,
      dueResponseAt,
      dueResolutionAt,
    );

  const ticketId = Number(result.lastInsertRowid);
  const insertAttachment = db.prepare(
    "INSERT INTO ticket_attachments (ticket_id, file_name, stored_name, mime_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  );
  for (const attachment of draft.attachments) {
    insertAttachment.run(
      ticketId,
      attachment.fileName,
      attachment.storedName,
      attachment.mimeType,
      attachment.size,
      createdAt,
    );
  }

  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'criado', ?, ?)",
  ).run(ticketId, user.id, payload.createdDetail, createdAt);

  const existingFields = new Set(listFormFields(false).map((field) => field.id));
  const insertFieldValue = db.prepare(
    "INSERT INTO ticket_field_values (ticket_id, field_id, value) VALUES (?, ?, ?)",
  );
  for (const item of payload.customValues) {
    if (existingFields.has(item.fieldId)) insertFieldValue.run(ticketId, item.fieldId, item.value);
  }

  logActivity({
    kind: "chamado",
    action: "Abertura",
    summary: `Chamado aberto: ${payload.subject}`,
    detail: `Solicitante: ${payload.requesterName} · ${payload.teamName} · ${payload.categoryName}`,
    actorId: user.id,
    actorName: user.name,
    userId: payload.requesterId,
    userName: payload.requesterName,
    ticketId,
    teamId: payload.teamId,
    teamName: payload.teamName,
    equipmentId: payload.equipmentId,
    equipmentName: payload.equipmentName,
    priority: priority.slug,
  });

  // Os arquivos agora pertencem ao chamado: o rascunho sai sem apagá-los.
  deleteTicketDraft(draft.id, { removeFiles: false });
  refreshTicketViews(ticketId);
  revalidatePath("/chamados/novo");
  redirect(`/chamados/${ticketId}?novo=1`);
}

/** Descarta o rascunho revisado, apagando também os arquivos enviados. */
export async function discardTicketDraftAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const draftId = Number(formData.get("draft_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (draft && draft.createdBy === user.id) deleteTicketDraft(draft.id, { removeFiles: true });
  revalidatePath("/chamados/novo");
  redirect("/chamados/novo");
}

/** O solicitante ajusta título, descrição e enquadramento do próprio chamado enquanto ele está ativo. */
export async function updateOwnTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados");
  if (ticket.requester_id !== user.id) redirect("/chamados");

  if (!OPEN_STATUSES.includes(ticket.status)) {
    redirect(`/chamados/${ticketId}?erro=encerrado`);
  }

  const keepNew = formData.get("novo") === "1";
  const subject = String(formData.get("subject") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  if (subject.length < 5 || description.length < 10) {
    redirect(`/chamados/${ticketId}?erro=dados${keepNew ? "&novo=1" : ""}`);
  }
  const db = getDb();
  const priority = String(formData.get("priority") ?? ticket.priority);
  const requestedCategory = formData.get("category_id");
  const categoryId =
    requestedCategory === null ? ticket.category_id : Number(requestedCategory) || null;
  const requestedEquipment = formData.get("equipment_id");
  const equipmentId = requestedEquipment === null
    ? ticket.equipment_id
    : Number(requestedEquipment) || null;
  const requestedSector = formData.get("sector_id");
  const sectorId = requestedSector === null ? ticket.sector_id : Number(requestedSector) || null;

  const now = new Date().toISOString();
  const sets: string[] = ["updated_at = ?"];
  const params: Array<string | number | null> = [now];
  const details: string[] = [];

  if (subject !== ticket.subject) {
    sets.push("subject = ?");
    params.push(subject);
    details.push("Título atualizado");
  }

  if (description !== ticket.description) {
    sets.push("description = ?");
    params.push(description);
    details.push("Descrição atualizada");
  }

  if (priority !== ticket.priority && findFormOption("prioridade", priority)) {
    sets.push("priority = ?");
    params.push(priority);
    details.push(
      `Prioridade: ${optionName("prioridade", ticket.priority)} → ${optionName("prioridade", priority)}`,
    );
    if (ticket.team_id) {
      const team = db
        .prepare("SELECT response_minutes, resolution_minutes FROM teams WHERE id = ?")
        .get(ticket.team_id) as
        | { response_minutes: number; resolution_minutes: number }
        | undefined;
      if (team) {
        const factor = findFormOption("prioridade", priority)?.factor || 1;
        const base = new Date(ticket.created_at).getTime();
        sets.push("due_response_at = ?", "due_resolution_at = ?");
        params.push(
          new Date(base + team.response_minutes * factor * 60_000).toISOString(),
          new Date(base + team.resolution_minutes * factor * 60_000).toISOString(),
        );
      }
    }
  }

  if (categoryId !== (ticket.category_id ?? null)) {
    const category = categoryId
      ? (db.prepare("SELECT name FROM categories WHERE id = ?").get(categoryId) as
          | { name: string }
          | undefined)
      : undefined;
    sets.push("category_id = ?");
    params.push(category ? categoryId : null);
    details.push(`Categoria: ${category?.name ?? "não classificada"}`);
  }

  let nextEquipmentId = ticket.equipment_id ?? null;
  let nextEquipmentName = ticket.equipment_name ?? "";
  if (equipmentId !== nextEquipmentId) {
    const equipment = equipmentId
      ? (db.prepare("SELECT name FROM equipment WHERE id = ?").get(equipmentId) as
          | { name: string }
          | undefined)
      : undefined;
    nextEquipmentId = equipment ? equipmentId : null;
    nextEquipmentName = equipment?.name ?? "";
    sets.push("equipment_id = ?");
    params.push(nextEquipmentId);
    details.push(`Equipamento: ${equipment?.name ?? "nenhum"}`);
  }

  if (sectorId !== (ticket.sector_id ?? null)) {
    const sector = sectorId
      ? (db.prepare("SELECT name FROM sectors WHERE id = ?").get(sectorId) as
          | { name: string }
          | undefined)
      : undefined;
    sets.push("sector_id = ?");
    params.push(sector ? sectorId : null);
    details.push(`Setor: ${sector?.name ?? "não informado"}`);
  }

  if (!details.length) {
    redirect(`/chamados/${ticketId}${keepNew ? "?novo=1" : ""}`);
  }

  db.prepare(`UPDATE tickets SET ${sets.join(", ")} WHERE id = ?`).run(...params, ticketId);
  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'alteracao', ?, ?)",
  ).run(ticketId, user.id, `Solicitante atualizou o chamado: ${details.join("; ")}`, now);

  logActivity({
    kind: "chamado",
    action: "Edição pelo solicitante",
    summary: `Chamado atualizado pelo solicitante: ${details.join("; ")}`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
    ticketId,
    equipmentId: nextEquipmentId,
    equipmentName: nextEquipmentName,
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority,
  });

  refreshTicketViews(ticketId);
  redirect(`/chamados/${ticketId}${keepNew ? "?novo=1" : ""}`);
}

export async function addMessageAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const db = getDb();
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const body = String(formData.get("body") ?? "").trim();
  const wantsInternal = formData.get("internal") === "1";
  const staff = user.role === "admin" || user.role === "agente";
  const internal = wantsInternal && staff ? 1 : 0;

  if (!ticketId || body.length === 0) redirect(`/chamados/${ticketId || ""}`);

  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados");
  if (!staff && ticket.requester_id !== user.id) redirect("/chamados");

  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO ticket_messages (ticket_id, author_id, body, internal, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(ticketId, user.id, body, internal, now);

  const updates: string[] = ["updated_at = ?"];
  const params: Array<string | number> = [now];

  if (staff && !internal && !ticket.first_response_at) {
    updates.push("first_response_at = ?");
    params.push(now);
  }
  if (staff && !internal && ticket.status === "aberto") {
    updates.push("status = ?");
    params.push("em_andamento");
  }

  db.prepare(`UPDATE tickets SET ${updates.join(", ")} WHERE id = ?`).run(...params, ticketId);

  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(
    ticketId,
    user.id,
    internal ? "nota_interna" : "resposta",
    internal ? "Nota interna adicionada" : "Resposta publicada",
    now,
  );

  logActivity({
    kind: "mensagem",
    action: internal ? "Nota interna" : "Resposta",
    summary: `${internal ? "Nota interna" : "Resposta"} em ${ticket.subject}`,
    detail: body.length > 240 ? `${body.slice(0, 240)}…` : body,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
    ticketId,
    equipmentId: ticket.equipment_id,
    equipmentName: ticket.equipment_name ?? "",
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority: ticket.priority,
  });

  refreshTicketViews(ticketId);
  const keepNew = formData.get("novo") === "1";
  redirect(`/chamados/${ticketId}${keepNew ? "?novo=1" : ""}#timeline`);
}

export async function updateTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.role === "solicitante") redirect("/chamados");
  const isAdmin = user.role === "admin";
  const db = getDb();

  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados");

  // O técnico só altera propriedades depois de assumir o chamado; o administrador pode sempre.
  if (user.role === "agente" && ticket.assignee_id !== user.id) {
    redirect(`/chamados/${ticketId}?erro=assumir`);
  }

  const status = String(formData.get("status") ?? ticket.status) as TicketStatus;
  const priority = String(formData.get("priority") ?? ticket.priority);
  const requestedCategory = formData.get("category_id");
  const categoryId =
    requestedCategory === null ? ticket.category_id : Number(requestedCategory) || null;
  const requestedTeam = formData.get("team_id");
  const teamId =
    requestedTeam === null ? ticket.team_id : Number(requestedTeam) || null;
  const requestedEquipment = formData.get("equipment_id");
  const equipmentId = requestedEquipment === null
    ? ticket.equipment_id
    : Number(requestedEquipment) || null;
  const requestedSector = formData.get("sector_id");
  const sectorId = requestedSector === null ? ticket.sector_id : Number(requestedSector) || null;

  const now = new Date().toISOString();
  const details: string[] = [];
  const sets: string[] = ["updated_at = ?"];
  const params: Array<string | number | null> = [now];

  if (status !== ticket.status) {
    sets.push("status = ?");
    params.push(status);
    details.push(`Status: ${STATUS_LABELS[ticket.status]} → ${STATUS_LABELS[status]}`);

    if (status === "resolvido") {
      sets.push("resolved_at = ?");
      params.push(now);
      sets.push("closed_at = NULL");
    } else if (status === "fechado" || status === "cancelado") {
      sets.push("closed_at = ?");
      params.push(now);
      if (!ticket.resolved_at) {
        sets.push("resolved_at = ?");
        params.push(now);
      }
    } else {
      sets.push("resolved_at = NULL", "closed_at = NULL");
    }
  }

  if (priority !== ticket.priority) {
    sets.push("priority = ?");
    params.push(priority);
    details.push(
      `Prioridade: ${optionName("prioridade", ticket.priority)} → ${optionName("prioridade", priority)}`,
    );
    if (status === ticket.status && teamId && teamId === ticket.team_id) {
      const team = db.prepare("SELECT * FROM teams WHERE id = ?").get(teamId) as
        | TeamRow
        | undefined;
      if (team) {
        const factor = findFormOption("prioridade", priority)?.factor || 1;
        const base = new Date(ticket.created_at).getTime();
        sets.push("due_response_at = ?", "due_resolution_at = ?");
        params.push(
          new Date(base + team.response_minutes * factor * 60_000).toISOString(),
          new Date(base + team.resolution_minutes * factor * 60_000).toISOString(),
        );
      }
    }
  }

  if (categoryId !== ticket.category_id) {
    const category = categoryId
      ? (db.prepare("SELECT name FROM categories WHERE id = ?").get(categoryId) as
          | { name: string }
          | undefined)
      : undefined;
    const finalCategory = category ? categoryId : null;
    if (finalCategory !== ticket.category_id) {
      sets.push("category_id = ?");
      params.push(finalCategory);
      details.push(`Categoria: ${category?.name ?? "não classificada"}`);
    }
  }

  if (teamId !== ticket.team_id) {
    sets.push("team_id = ?");
    params.push(teamId);
    const team = teamId
      ? (db.prepare("SELECT name, response_minutes, resolution_minutes FROM teams WHERE id = ?").get(
          teamId,
        ) as Pick<TeamRow, "name" | "response_minutes" | "resolution_minutes"> | undefined)
      : undefined;
    if (team) {
      const factor = findFormOption("prioridade", priority)?.factor || 1;
      const base = new Date(ticket.created_at).getTime();
      sets.push("due_response_at = ?", "due_resolution_at = ?");
      params.push(
        new Date(base + team.response_minutes * factor * 60_000).toISOString(),
        new Date(base + team.resolution_minutes * factor * 60_000).toISOString(),
      );
    } else {
      sets.push("due_response_at = NULL", "due_resolution_at = NULL");
    }
    details.push(`Fila: ${team?.name ?? "Sem fila"}`);
  }

  const currentEquipment = ticket.equipment_id ?? null;
  if (equipmentId !== currentEquipment) {
    const equipment = equipmentId
      ? (db.prepare("SELECT name FROM equipment WHERE id = ?").get(equipmentId) as
          | { name: string }
          | undefined)
      : undefined;
    const finalEquipment = equipment ? equipmentId : null;
    if (finalEquipment !== currentEquipment) {
      sets.push("equipment_id = ?");
      params.push(finalEquipment);
      details.push(`Equipamento: ${equipment?.name ?? "nenhum"}`);
    }
  }

  const currentSector = ticket.sector_id ?? null;
  if (sectorId !== currentSector) {
    const sector = sectorId
      ? (db.prepare("SELECT name FROM sectors WHERE id = ?").get(sectorId) as
          | { name: string }
          | undefined)
      : undefined;
    const finalSector = sector ? sectorId : null;
    if (finalSector !== currentSector) {
      sets.push("sector_id = ?");
      params.push(finalSector);
      details.push(`Setor: ${sector?.name ?? "não informado"}`);
    }
  }

  // Somente o administrador delega o atendimento; o técnico apenas assume para si.
  const requestedAssignee = formData.get("assignee_id");
  if (isAdmin && requestedAssignee !== null) {
    const assigneeId = Number(requestedAssignee) || null;
    let assigneeName: string | null = null;
    if (assigneeId) {
      const target = db
        .prepare("SELECT name, role, active FROM users WHERE id = ?")
        .get(assigneeId) as { name: string; role: Role; active: number } | undefined;
      if (!target || target.active !== 1 || target.role === "solicitante") {
        redirect(`/chamados/${ticketId}?erro=delegar`);
      }
      assigneeName = target.name;
    }
    if (assigneeId !== (ticket.assignee_id ?? null)) {
      sets.push("assignee_id = ?");
      params.push(assigneeId);
      if (assigneeId && ticket.status === "aberto" && status === ticket.status) {
        sets.push("status = ?");
        params.push("em_andamento");
      }
      details.push(
        assigneeName ? `Responsável: ${assigneeName}` : "Chamado sem responsável",
      );
    }
  }

  db.prepare(`UPDATE tickets SET ${sets.join(", ")} WHERE id = ?`).run(...params, ticketId);

  if (details.length) {
    db.prepare(
      "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'alteracao', ?, ?)",
    ).run(ticketId, user.id, details.join(" · "), now);
  }

  const activityTeam =
    teamId === null
      ? "Sem fila"
      : ((db.prepare("SELECT name FROM teams WHERE id = ?").get(teamId) as
          | { name: string }
          | undefined)?.name ?? "");
  const activityEquipment =
    equipmentId === ticket.equipment_id
      ? (ticket.equipment_name ?? "")
      : ((db.prepare("SELECT name FROM equipment WHERE id = ?").get(equipmentId) as
          | { name: string }
          | undefined)?.name ?? "");

  logActivity({
    kind: "chamado",
    action: "Atualização",
    summary: `Chamado atualizado: ${ticket.subject}`,
    detail: details.join(" · "),
    actorId: user.id,
    actorName: user.name,
    ticketId,
    equipmentId,
    equipmentName: activityEquipment,
    teamId,
    teamName: activityTeam,
    priority,
  });

  refreshTicketViews(ticketId);
  redirect(`/chamados/${ticketId}`);
}

/** Encerramento rápido: resolvido, fechado ou cancelado, sempre com revisão no modal. */
export async function finalizeTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.role === "solicitante") redirect("/chamados");
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados");
  if (user.role === "agente" && ticket.assignee_id !== user.id) {
    redirect(`/chamados/${ticketId}?erro=assumir`);
  }

  const status = String(formData.get("status") ?? "");
  if (!["resolvido", "fechado", "cancelado"].includes(status)) {
    redirect(`/chamados/${ticketId}`);
  }

  const now = new Date().toISOString();
  const db = getDb();
  db.prepare(
    "UPDATE tickets SET status = ?, resolved_at = ?, closed_at = ?, updated_at = ? WHERE id = ?",
  ).run(status, ticket.resolved_at ?? now, now, now, ticketId);

  const label = STATUS_LABELS[status as TicketStatus];
  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'alteracao', ?, ?)",
  ).run(ticketId, user.id, `Chamado finalizado como ${label}`, now);

  logActivity({
    kind: "chamado",
    action: "Finalização",
    summary: `Chamado finalizado como ${label}: ${ticket.subject}`,
    actorId: user.id,
    actorName: user.name,
    ticketId,
    equipmentId: ticket.equipment_id,
    equipmentName: ticket.equipment_name ?? "",
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority: ticket.priority,
  });

  refreshTicketViews(ticketId);
  redirect(`/chamados/${ticketId}`);
}

/** Assumir chamado: o técnico se torna responsável pelo atendimento. */
export async function claimTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.role !== "agente" && user.role !== "admin") redirect("/chamados");
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados");

  if (ticket.assignee_id && ticket.assignee_id !== user.id) {
    redirect(`/chamados/${ticketId}?erro=assumido`);
  }

  const now = new Date().toISOString();
  const status = ticket.status === "aberto" ? "em_andamento" : ticket.status;
  const db = getDb();
  db.prepare("UPDATE tickets SET assignee_id = ?, status = ?, updated_at = ? WHERE id = ?").run(
    user.id,
    status,
    now,
    ticketId,
  );
  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'atribuicao', ?, ?)",
  ).run(ticketId, user.id, `Chamado assumido por ${user.name}`, now);

  logActivity({
    kind: "chamado",
    action: "Assunção",
    summary: `${user.name} assumiu o chamado: ${ticket.subject}`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
    ticketId,
    equipmentId: ticket.equipment_id,
    equipmentName: ticket.equipment_name ?? "",
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority: ticket.priority,
  });

  refreshTicketViews(ticketId);
  redirect(`/chamados/${ticketId}?ok=assumido`);
}

/** Delega o atendimento a um técnico ou administrador ativo (ou deixa sem responsável). */
export async function delegateTicketAction(formData: FormData): Promise<void> {
  const user = await requireAdmin();
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados");

  const db = getDb();
  const assigneeId = Number(formData.get("assignee_id") ?? 0) || null;

  let assigneeName: string | null = null;
  if (assigneeId) {
    const target = db
      .prepare("SELECT id, name, role, active FROM users WHERE id = ?")
      .get(assigneeId) as { id: number; name: string; role: Role; active: number } | undefined;
    if (!target || target.active !== 1 || target.role === "solicitante") {
      redirect(`/chamados/${ticketId}?erro=delegar`);
    }
    assigneeName = target.name;
  }

  const now = new Date().toISOString();
  const status = assigneeId && ticket.status === "aberto" ? "em_andamento" : ticket.status;

  db.prepare("UPDATE tickets SET assignee_id = ?, status = ?, updated_at = ? WHERE id = ?").run(
    assigneeId,
    status,
    now,
    ticketId,
  );
  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'atribuicao', ?, ?)",
  ).run(
    ticketId,
    user.id,
    assigneeName ? `Atendimento delegado para ${assigneeName}` : "Chamado sem responsável",
    now,
  );

  logActivity({
    kind: "chamado",
    action: "Delegação",
    summary: assigneeName
      ? `${ticket.subject} delegado para ${assigneeName}`
      : `${ticket.subject} ficou sem responsável`,
    actorId: user.id,
    actorName: user.name,
    userId: assigneeId,
    userName: assigneeName ?? "",
    ticketId,
    equipmentId: ticket.equipment_id,
    equipmentName: ticket.equipment_name ?? "",
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority: ticket.priority,
  });

  refreshTicketViews(ticketId);
  redirect(`/chamados/${ticketId}`);
}

export async function createTeamAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const response = Number(formData.get("response_minutes") ?? 60) || 60;
  const resolution = Number(formData.get("resolution_minutes") ?? 480) || 480;
  if (name.length < 2) redirect("/filas?erro=nome");

  const db = getDb();
  const exists = db.prepare("SELECT id FROM teams WHERE lower(name) = lower(?)").get(name);
  if (exists) redirect("/filas?erro=duplicada");

  const created = db
    .prepare(
      "INSERT INTO teams (name, description, response_minutes, resolution_minutes, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(name, description, response, resolution, new Date().toISOString());

  logActivity({
    kind: "fila",
    action: "Cadastro",
    summary: `Fila criada: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
    teamId: Number(created.lastInsertRowid),
    teamName: name,
  });

  revalidatePath("/filas");
  revalidatePath("/chamados/novo");
  redirect("/filas");
}

export async function updateTeamAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("team_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const response = Number(formData.get("response_minutes") ?? 60) || 60;
  const resolution = Number(formData.get("resolution_minutes") ?? 480) || 480;
  if (!id || name.length < 2) redirect("/filas?erro=nome");

  getDb()
    .prepare(
      "UPDATE teams SET name = ?, description = ?, response_minutes = ?, resolution_minutes = ? WHERE id = ?",
    )
    .run(name, description, response, resolution, id);

  logActivity({
    kind: "fila",
    action: "Edição",
    summary: `Fila atualizada: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
    teamId: id,
    teamName: name,
  });

  revalidatePath("/filas");
  revalidatePath("/chamados");
  revalidatePath("/chamados/novo");
  redirect("/filas");
}

function normalizeLogin(value: string): string {
  return value.trim().toLowerCase();
}

function isValidLogin(login: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(login);
}

export async function createUserAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  const login = normalizeLogin(String(formData.get("login") ?? ""));
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const sectorId = Number(formData.get("sector_id") ?? 0) || null;
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "solicitante") as Role;
  const photoPath = (await savePhoto(formData.get("photo"))) ?? "";
  // Administradores não atuam em fila de atendimento.
  const teamId = role === "admin" ? null : Number(formData.get("team_id") ?? 0) || null;

  if (name.length < 2 || !isValidLogin(login) || !email.includes("@") || password.length < 6) {
    redirect("/usuarios?erro=dados");
  }

  const exists = db
    .prepare("SELECT id FROM users WHERE lower(login) = ? OR lower(email) = ?")
    .get(login, email) as { id: number } | undefined;
  if (exists) redirect("/usuarios?erro=duplicado");

  const created = db
    .prepare(
      "INSERT INTO users (name, login, email, sector_id, password_hash, role, team_id, photo_path, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
    )
    .run(
      name,
      login,
      email,
      sectorId,
      hashPassword(password),
      role,
      teamId,
      photoPath,
      new Date().toISOString(),
    );

  logActivity({
    kind: "usuario",
    action: "Cadastro",
    summary: `Usuário criado: ${name}`,
    detail: `Login ${login} · ${role === "admin" ? "Administrador" : role === "agente" ? "Técnico" : "Solicitante"}`,
    actorId: admin.id,
    actorName: admin.name,
    userId: Number(created.lastInsertRowid),
    userName: name,
  });

  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function updateUserAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const userId = Number(formData.get("user_id") ?? 0);
  let name = String(formData.get("name") ?? "").trim();
  let login = normalizeLogin(String(formData.get("login") ?? ""));
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const sectorId = Number(formData.get("sector_id") ?? 0) || null;
  let role = String(formData.get("role") ?? "solicitante") as Role;
  const requestedTeam = Number(formData.get("team_id") ?? 0) || null;

  if (!userId) redirect("/usuarios?erro=dados");

  const target = db
    .prepare("SELECT id, name, login, role, is_primary, photo_path FROM users WHERE id = ?")
    .get(userId) as
    | { id: number; name: string; login: string; role: Role; is_primary: number; photo_path: string }
    | undefined;
  if (!target) redirect("/usuarios?erro=dados");

  // A conta primária acompanha o sistema: nome, login e papel são fixos.
  if (target.is_primary === 1) {
    name = target.name;
    login = target.login;
    role = "admin";
  }

  if (name.length < 2 || !isValidLogin(login) || !email.includes("@")) {
    redirect("/usuarios?erro=dados");
  }
  if (userId === admin.id && role !== "admin") {
    redirect("/usuarios?erro=proprio");
  }

  // Administradores não atuam em fila de atendimento.
  const teamId = role === "admin" ? null : requestedTeam;
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  const photoPath = uploadedPhoto ?? (removePhoto ? "" : target.photo_path);
  if ((uploadedPhoto || removePhoto) && target.photo_path) removeUpload(target.photo_path);

  const exists = db
    .prepare("SELECT id FROM users WHERE (lower(login) = ? OR lower(email) = ?) AND id != ?")
    .get(login, email, userId) as { id: number } | undefined;
  if (exists) redirect("/usuarios?erro=duplicado");

  db.prepare(
    "UPDATE users SET name = ?, login = ?, email = ?, sector_id = ?, role = ?, team_id = ?, photo_path = ? WHERE id = ?",
  ).run(name, login, email, sectorId, role, teamId, photoPath, userId);

  logActivity({
    kind: "usuario",
    action: "Edição",
    summary: `Usuário atualizado: ${name}`,
    detail: `Login ${login}`,
    actorId: admin.id,
    actorName: admin.name,
    userId,
    userName: name,
  });

  revalidatePath("/usuarios");
  revalidatePath("/", "layout");
  redirect("/usuarios");
}

export async function deleteUserAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const userId = Number(formData.get("user_id") ?? 0);
  if (!userId) redirect("/usuarios?erro=dados");
  if (userId === admin.id) redirect("/usuarios?erro=proprio");

  const user = db.prepare("SELECT id, name, role FROM users WHERE id = ?").get(userId) as
    | { id: number; name: string; role: Role }
    | undefined;
  if (!user) redirect("/usuarios?erro=dados");

  if (user.role === "admin") {
    const admins = db
      .prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND active = 1")
      .get() as { total: number };
    if (admins.total <= 1) redirect("/usuarios?erro=ultimo_admin");
  }

  const history = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tickets WHERE requester_id = ? OR assignee_id = ?)
            + (SELECT COUNT(*) FROM ticket_messages WHERE author_id = ?)
            + (SELECT COUNT(*) FROM ticket_events WHERE actor_id = ?)
            + (SELECT COUNT(*) FROM print_supply_movements WHERE actor_id = ?)
            + (SELECT COUNT(*) FROM equipment WHERE user_id = ?) AS total`,
    )
    .get(userId, userId, userId, userId, userId, userId) as { total: number };
  if (history.total > 0) redirect("/usuarios?erro=com_historico");

  db.prepare("DELETE FROM users WHERE id = ?").run(userId);

  logActivity({
    kind: "usuario",
    action: "Exclusão",
    summary: `Usuário excluído: ${user.name}`,
    actorId: admin.id,
    actorName: admin.name,
    userId,
    userName: user.name,
  });

  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function toggleUserAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = Number(formData.get("user_id") ?? 0);
  const active = formData.get("active") === "1" ? 0 : 1;
  if (!userId) redirect("/usuarios");
  if (userId === admin.id) redirect("/usuarios?erro=proprio");

  const db = getDb();
  const target = db.prepare("SELECT name FROM users WHERE id = ?").get(userId) as
    | { name: string }
    | undefined;
  db.prepare("UPDATE users SET active = ? WHERE id = ?").run(active, userId);
  if (!active) db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);

  logActivity({
    kind: "usuario",
    action: active ? "Reativação" : "Desativação",
    summary: `Usuário ${active ? "reativado" : "desativado"}: ${target?.name ?? `#${userId}`}`,
    actorId: admin.id,
    actorName: admin.name,
    userId,
    userName: target?.name ?? "",
  });

  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function resetPasswordAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = Number(formData.get("user_id") ?? 0);
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("password_confirm") ?? "");
  if (!userId || password.length < 6 || password !== confirmation) {
    redirect("/usuarios?erro=senha");
  }

  const target = getDb().prepare("SELECT name FROM users WHERE id = ?").get(userId) as
    | { name: string }
    | undefined;
  getDb()
    .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
    .run(hashPassword(password), userId);
  getDb().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);

  logActivity({
    kind: "usuario",
    action: "Redefinição de senha",
    summary: `Senha redefinida: ${target?.name ?? `#${userId}`}`,
    actorId: admin.id,
    actorName: admin.name,
    userId,
    userName: target?.name ?? "",
  });

  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function changePasswordAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirmation = String(formData.get("password_confirm") ?? "");

  const row = getDb().prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as
    | { password_hash: string }
    | undefined;
  if (
    !row ||
    !verifyPassword(current, row.password_hash) ||
    next.length < 6 ||
    next !== confirmation
  ) {
    redirect("/perfil?erro=senha");
  }

  getDb()
    .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
    .run(hashPassword(next), user.id);
  logActivity({
    kind: "usuario",
    action: "Alteração de senha",
    summary: `${user.name} alterou a própria senha`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });
  redirect("/perfil?ok=1");
}

/** O próprio usuário atualiza ou remove a foto do perfil. */
export async function updateProfilePhotoAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  if (!uploadedPhoto && !removePhoto) redirect("/perfil?erro=foto");

  const current = getDb()
    .prepare("SELECT photo_path FROM users WHERE id = ?")
    .get(user.id) as { photo_path: string } | undefined;
  const photoPath = uploadedPhoto ?? "";
  if (current?.photo_path && (uploadedPhoto || removePhoto)) {
    removeUpload(current.photo_path);
  }

  getDb().prepare("UPDATE users SET photo_path = ? WHERE id = ?").run(photoPath, user.id);

  logActivity({
    kind: "usuario",
    action: "Foto de perfil",
    summary: `${user.name} ${uploadedPhoto ? "atualizou" : "removeu"} a própria foto`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });

  revalidatePath("/perfil");
  revalidatePath("/", "layout");
  redirect("/perfil?ok=foto");
}

/* ------------------------------------------------------------------ *
 * Administração: categorias, itens do formulário e equipamentos
 * ------------------------------------------------------------------ */

/** Gera o código gravado no chamado: sem acentos, minúsculo e com hífens. */
function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const EQUIPMENT_CATEGORY_PATHS = {
  computador: "/admin/equipamentos/computadores",
  smartphone: "/admin/equipamentos/smartphones",
  outro: "/admin/equipamentos/outros",
} as const;

function equipmentCategoryFrom(
  value: FormDataEntryValue | null,
): keyof typeof EQUIPMENT_CATEGORY_PATHS {
  return value === "computador" || value === "smartphone" ? value : "outro";
}

function equipmentTypeValue(
  category: keyof typeof EQUIPMENT_CATEGORY_PATHS,
  value: FormDataEntryValue | null,
): string {
  if (
    EQUIPMENT_TYPES.some((type) => type.value === value) ||
    OTHER_EQUIPMENT_TYPES.some((type) => type.value === value)
  ) {
    return String(value);
  }
  if (category === "computador") return "notebook";
  if (category === "smartphone") return "celular";
  return "outro";
}

function equipmentStatusValue(value: FormDataEntryValue | null): string {
  return EQUIPMENT_STATUSES.some((status) => status.value === value) ? String(value) : "livre";
}

function equipmentField(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function createEquipmentAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const category = equipmentCategoryFrom(formData.get("category"));
  const path = EQUIPMENT_CATEGORY_PATHS[category];
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) redirect(`${path}?erro=dados`);

  const userId = Number(formData.get("user_id") ?? 0) || null;
  const sectorId = Number(formData.get("sector_id") ?? 0) || null;

  validateCustomFields("equipamento", formData, path);
  const db = getDb();
  const photoPath = (await savePhoto(formData.get("photo"))) ?? "";
  const created = db
    .prepare(
      `INSERT INTO equipment (
         category, name, asset_tag, type, brand, model, serial, location, user_id, sector_id,
         status, processor, cpu_frequency, generation, ram, ram_type, storage_type, storage_gb,
         phone_number, contact_email, imei1, imei2, notes, photo_path, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      category,
      name,
      equipmentField(formData, "asset_tag"),
      equipmentTypeValue(category, formData.get("type")),
      equipmentField(formData, "brand"),
      equipmentField(formData, "model"),
      equipmentField(formData, "serial"),
      equipmentField(formData, "location"),
      userId,
      sectorId,
      equipmentStatusValue(formData.get("status")),
      equipmentField(formData, "processor"),
      equipmentField(formData, "cpu_frequency"),
      equipmentField(formData, "generation"),
      equipmentField(formData, "ram"),
      equipmentField(formData, "ram_type"),
      equipmentField(formData, "storage_type"),
      equipmentField(formData, "storage_gb"),
      equipmentField(formData, "phone_number"),
      equipmentField(formData, "contact_email"),
      equipmentField(formData, "imei1"),
      equipmentField(formData, "imei2"),
      equipmentField(formData, "notes"),
      photoPath,
      new Date().toISOString(),
    );

  saveCustomFieldValues(
    db,
    "equipamento",
    "equipment_field_values",
    "equipment_id",
    Number(created.lastInsertRowid),
    formData,
  );

  logActivity({
    kind: "equipamento",
    action: "Cadastro",
    summary: `Equipamento cadastrado: ${name}`,
    detail: [
      `Categoria: ${category}`,
      equipmentField(formData, "asset_tag") ? `Patrimônio: ${equipmentField(formData, "asset_tag")}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: Number(created.lastInsertRowid),
    equipmentName: name,
  });

  revalidatePath(EQUIPMENT_PATH);
  revalidatePath(path);
  redirect(`${path}?ok=salvo`);
}

export async function updateEquipmentAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("equipment_id") ?? 0);
  const db = getDb();
  const current = db.prepare("SELECT category, photo_path FROM equipment WHERE id = ?").get(id) as
    | { category: keyof typeof EQUIPMENT_CATEGORY_PATHS; photo_path: string }
    | undefined;
  const category = current?.category ?? equipmentCategoryFrom(formData.get("category"));
  const path = EQUIPMENT_CATEGORY_PATHS[category];
  const name = String(formData.get("name") ?? "").trim();
  if (!id || name.length < 2) redirect(`${path}?erro=dados`);

  const userId = Number(formData.get("user_id") ?? 0) || null;
  const sectorId = Number(formData.get("sector_id") ?? 0) || null;

  validateCustomFields("equipamento", formData, path);
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  const photoPath = uploadedPhoto ?? (removePhoto ? "" : (current?.photo_path ?? ""));
  if ((uploadedPhoto || removePhoto) && current?.photo_path) removeUpload(current.photo_path);
  db.prepare(
    `UPDATE equipment
        SET category = ?, name = ?, asset_tag = ?, type = ?, brand = ?, model = ?, serial = ?,
            location = ?, user_id = ?, sector_id = ?, status = ?, processor = ?, cpu_frequency = ?,
            generation = ?, ram = ?, ram_type = ?, storage_type = ?, storage_gb = ?,
            phone_number = ?, contact_email = ?, imei1 = ?, imei2 = ?, notes = ?, photo_path = ?
      WHERE id = ?`,
  ).run(
    category,
    name,
    equipmentField(formData, "asset_tag"),
    equipmentTypeValue(category, formData.get("type")),
    equipmentField(formData, "brand"),
    equipmentField(formData, "model"),
    equipmentField(formData, "serial"),
    equipmentField(formData, "location"),
    userId,
    sectorId,
    equipmentStatusValue(formData.get("status")),
    equipmentField(formData, "processor"),
    equipmentField(formData, "cpu_frequency"),
    equipmentField(formData, "generation"),
    equipmentField(formData, "ram"),
    equipmentField(formData, "ram_type"),
    equipmentField(formData, "storage_type"),
    equipmentField(formData, "storage_gb"),
    equipmentField(formData, "phone_number"),
    equipmentField(formData, "contact_email"),
    equipmentField(formData, "imei1"),
    equipmentField(formData, "imei2"),
    equipmentField(formData, "notes"),
    photoPath,
    id,
  );

  saveCustomFieldValues(
    db,
    "equipamento",
    "equipment_field_values",
    "equipment_id",
    id,
    formData,
  );

  logActivity({
    kind: "equipamento",
    action: "Edição",
    summary: `Equipamento atualizado: ${name}`,
    detail: equipmentField(formData, "asset_tag")
      ? `Patrimônio: ${equipmentField(formData, "asset_tag")}`
      : "",
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: id,
    equipmentName: name,
  });

  revalidatePath(EQUIPMENT_PATH);
  revalidatePath(path);
  redirect(`${path}?ok=salvo`);
}

export async function createSectorAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) redirect("/admin/setores?erro=dados");

  const exists = db
    .prepare("SELECT id FROM sectors WHERE lower(name) = lower(?)")
    .get(name) as { id: number } | undefined;
  if (exists) redirect("/admin/setores?erro=duplicado");

  const created = db
    .prepare("INSERT INTO sectors (name, notes, created_at) VALUES (?, ?, ?)")
    .run(name, String(formData.get("notes") ?? "").trim(), new Date().toISOString());

  logActivity({
    kind: "setor",
    action: "Cadastro",
    summary: `Setor criado: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath("/admin/setores");
  revalidatePath("/usuarios");
  redirect("/admin/setores");
}

export async function updateSectorAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("sector_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  if (!id || name.length < 2) redirect("/admin/setores?erro=dados");

  const exists = db
    .prepare("SELECT id FROM sectors WHERE lower(name) = lower(?) AND id != ?")
    .get(name, id) as { id: number } | undefined;
  if (exists) redirect("/admin/setores?erro=duplicado");

  db.prepare("UPDATE sectors SET name = ?, notes = ? WHERE id = ?").run(
    name,
    String(formData.get("notes") ?? "").trim(),
    id,
  );

  logActivity({
    kind: "setor",
    action: "Edição",
    summary: `Setor atualizado: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath("/admin/setores");
  revalidatePath("/usuarios");
  redirect("/admin/setores");
}

export async function deleteSectorAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("sector_id") ?? 0);
  if (!id) redirect("/admin/setores");

  const inUse = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM users WHERE sector_id = ?)
            + (SELECT COUNT(*) FROM tickets WHERE sector_id = ?) AS total`,
    )
    .get(id, id) as { total: number };
  if (inUse.total > 0) redirect("/admin/setores?erro=em_uso");

  const sector = db.prepare("SELECT name FROM sectors WHERE id = ?").get(id) as
    | { name: string }
    | undefined;
  db.prepare("DELETE FROM sectors WHERE id = ?").run(id);

  logActivity({
    kind: "setor",
    action: "Exclusão",
    summary: `Setor excluído: ${sector?.name ?? `#${id}`}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath("/admin/setores");
  revalidatePath("/usuarios");
  redirect("/admin/setores");
}

export async function deleteEquipmentAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("equipment_id") ?? 0);
  if (!id) redirect(EQUIPMENT_PATH);

  const db = getDb();
  const row = db.prepare("SELECT category, name, asset_tag FROM equipment WHERE id = ?").get(id) as
    | { category: keyof typeof EQUIPMENT_CATEGORY_PATHS; name: string; asset_tag: string }
    | undefined;
  const path = row ? EQUIPMENT_CATEGORY_PATHS[row.category] : EQUIPMENT_PATH;
  const returnPath =
    formData.get("return_to") === "lista" ? EQUIPMENT_LIST_PATH : path;

  // Registros com vínculos não são excluídos: o equipamento deve ser descartado/desativado.
  const links = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tickets WHERE equipment_id = ?)
            + (SELECT COUNT(*) FROM print_supply_movements WHERE printer_id = ?) AS total`,
    )
    .get(id, id) as { total: number };
  if (links.total > 0) redirect(`${returnPath}?erro=em_uso`);

  db.prepare("DELETE FROM equipment WHERE id = ?").run(id);

  logActivity({
    kind: "equipamento",
    action: "Exclusão",
    summary: `Equipamento excluído: ${row?.name ?? `#${id}`}`,
    detail: row?.asset_tag ? `Patrimônio: ${row.asset_tag}` : "",
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: id,
    equipmentName: row?.name ?? "",
  });

  revalidatePath(EQUIPMENT_PATH);
  revalidatePath(EQUIPMENT_LIST_PATH);
  revalidatePath(path);
  redirect(returnPath);
}

/* ------------------------------------------------------------------ *
 * Painel personalizável
 * ------------------------------------------------------------------ */

function dashboardScopeFrom(value: unknown): DashboardScope {
  return DASHBOARD_SCOPES.includes(value as DashboardScope)
    ? (value as DashboardScope)
    : "principal";
}

function dashboardSectionFrom(value: unknown): DashboardSection {
  return value === "summary" || value === "alerts" ? value : "dashboard";
}

function revalidateDashboardPanels() {
  revalidatePath("/");
  revalidatePath("/chamados/painel");
  revalidatePath("/admin/equipamentos");
  revalidatePath("/admin/impressao");
}

function saveDashboardLayout(
  userId: number,
  scope: DashboardScope,
  layout: Array<{ key: string; visible: boolean }>,
) {
  const db = getDb();
  db.exec("BEGIN");
  try {
    // Só substitui as chaves desta seção; o resumo e o dashboard têm layouts independentes.
    if (layout.length) {
      const placeholders = layout.map(() => "?").join(", ");
      db.prepare(
        `DELETE FROM dashboard_widgets
          WHERE user_id = ? AND scope = ? AND widget_key IN (${placeholders})`,
      ).run(userId, scope, ...layout.map((item) => item.key));
    }
    const insert = db.prepare(
      "INSERT INTO dashboard_widgets (user_id, scope, widget_key, position, visible) VALUES (?, ?, ?, ?, ?)",
    );
    layout.forEach((item, index) =>
      insert.run(userId, scope, item.key, index + 1, item.visible ? 1 : 0),
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  revalidateDashboardPanels();
}

/** Grava a nova ordem (arrastar ou setas) do painel sem recarregar a página no topo. */
export async function reorderDashboardAction(
  scope: DashboardScope,
  keys: string[],
  section: DashboardSection = "dashboard",
): Promise<void> {
  const user = await requireUser();
  const panel = dashboardScopeFrom(scope);
  const area = dashboardSectionFrom(section);
  const layout = getDashboardLayout(user, panel, area);
  const byKey = new Map(layout.map((item) => [item.key, item]));
  const next: Array<{ key: string; visible: boolean }> = [];

  for (const key of keys) {
    const item = byKey.get(key);
    if (!item) continue;
    next.push(item);
    byKey.delete(key);
  }
  for (const item of byKey.values()) next.push(item);

  saveDashboardLayout(user.id, panel, next);
}

/* ------------------------------------------------------------------ *
 * Colunas da listagem de chamados
 * ------------------------------------------------------------------ */

export async function saveTicketColumnsAction(formData: FormData): Promise<void> {
  const user = await requireAdmin();
  const selected = new Set(formData.getAll("columns").map(String));
  const available = availableColumns("admin");
  const db = getDb();

  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM ticket_column_prefs WHERE user_id = ?").run(user.id);
    const insert = db.prepare(
      "INSERT INTO ticket_column_prefs (user_id, column_key, position, visible) VALUES (?, ?, ?, ?)",
    );
    available.forEach((column, index) =>
      insert.run(user.id, column.key, index + 1, selected.has(column.key) ? 1 : 0),
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  revalidatePath("/chamados");
}

export async function toggleDashboardWidgetAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const scope = dashboardScopeFrom(formData.get("scope"));
  const section = dashboardSectionFrom(formData.get("section"));
  const key = String(formData.get("key") ?? "");
  const layout = getDashboardLayout(user, scope, section).map((item) =>
    item.key === key ? { ...item, visible: !item.visible } : item,
  );
  saveDashboardLayout(user.id, scope, layout);
}

/** Alterna entre resumo, dashboard e os dois, salvando a escolha por usuário. */
export async function saveDashboardModeAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const mode = String(formData.get("mode") ?? "");
  if (!["resumo", "dashboard", "ambos"].includes(mode)) return;
  getDb().prepare("UPDATE users SET dashboard_mode = ? WHERE id = ?").run(mode, user.id);
  revalidateDashboardPanels();
}

/* ------------------------------------------------------------------ *
 * Formulário de chamado personalizável
 * ------------------------------------------------------------------ */

const FORM_SCOPE_PATHS = {
  chamado: "/admin/formulario/campos",
  equipamento: "/admin/equipamentos/campos",
  impressora: "/admin/equipamentos/impressoras/campos",
  insumo: "/admin/impressao/campos",
} as const;

function formScopeFrom(value: FormDataEntryValue | null): keyof typeof FORM_SCOPE_PATHS {
  return value === "equipamento" || value === "insumo" ? value : "chamado";
}

/** Exige o preenchimento dos campos personalizados marcados como obrigatórios. */
function validateCustomFields(
  scope: "equipamento" | "impressora" | "insumo",
  formData: FormData,
  path: string,
) {
  for (const field of listFormFields(false, scope).filter((item) => item.system === 0)) {
    if (field.required && !String(formData.get(field.field_key) ?? "").trim()) {
      redirect(`${path}?erro=campos`);
    }
  }
}

/** Substitui as respostas dos campos personalizados de um registro. */
function saveCustomFieldValues(
  db: DatabaseSync,
  scope: "equipamento" | "impressora" | "insumo",
  table: "equipment_field_values" | "printer_field_values" | "supply_field_values",
  idColumn: "equipment_id" | "printer_id" | "supply_id",
  recordId: number,
  formData: FormData,
) {
  db.prepare(`DELETE FROM ${table} WHERE ${idColumn} = ?`).run(recordId);
  const insert = db.prepare(`INSERT INTO ${table} (${idColumn}, field_id, value) VALUES (?, ?, ?)`);
  for (const field of listFormFields(true, scope).filter((item) => item.system === 0)) {
    const value = String(formData.get(field.field_key) ?? "").trim();
    if (value) insert.run(recordId, field.id, value);
  }
}

function parseFieldType(value: FormDataEntryValue | null) {
  const type = FORM_FIELD_TYPES.find((item) => item.value === value);
  return type ? type.value : null;
}

function fieldWidth(value: FormDataEntryValue | null): "full" | "half" {
  return value === "half" ? "half" : "full";
}

/** Uma opção por linha; aceita também ponto e vírgula como separador. */
function parseFieldOptions(value: FormDataEntryValue | null): string {
  return String(value ?? "")
    .split(/[\n;]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .join("\n");
}

/** Substitui as opções de uma lista em `form_field_options`, preservando a ordem. */
function saveFieldOptions(db: DatabaseSync, fieldId: number, options: string) {
  db.prepare("DELETE FROM form_field_options WHERE field_id = ?").run(fieldId);
  const insert = db.prepare(
    "INSERT INTO form_field_options (field_id, position, value) VALUES (?, ?, ?)",
  );
  options
    .split("\n")
    .map((value) => value.trim())
    .filter(Boolean)
    .forEach((value, index) => insert.run(fieldId, index + 1, value));
}

export async function createFormFieldAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const db = getDb();
  const scope = formScopeFrom(formData.get("scope"));
  const path = FORM_SCOPE_PATHS[scope];
  const label = String(formData.get("label") ?? "").trim();
  const type = parseFieldType(formData.get("field_type"));
  if (label.length < 2 || !type) redirect(`${path}?erro=dados`);

  const options = type === "select" ? parseFieldOptions(formData.get("options")) : "";
  if (type === "select" && !options) redirect(`${path}?erro=opcoes`);

  const taken = new Set(
    (
      db.prepare("SELECT field_key FROM form_fields WHERE scope = ?").all(scope) as Array<{
        field_key: string;
      }>
    ).map((row) => row.field_key),
  );
  const base = `cf_${slugify(label) || "campo"}`;
  let key = base;
  let suffix = 1;
  while (taken.has(key)) key = `${base}_${++suffix}`;

  const last = db
    .prepare("SELECT COALESCE(MAX(position), -1) AS position FROM form_fields WHERE scope = ?")
    .get(scope) as { position: number };

  const created = db
    .prepare(
      `INSERT INTO form_fields (scope, field_key, label, field_type, placeholder, required, width, position, visible, system, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`,
    )
    .run(
      scope,
      key,
      label,
      type,
      String(formData.get("placeholder") ?? "").trim(),
      formData.get("required") ? 1 : 0,
      fieldWidth(formData.get("width")),
      last.position + 1,
      new Date().toISOString(),
    );
  saveFieldOptions(db, Number(created.lastInsertRowid), options);

  revalidatePath(path);
  if (scope === "chamado") revalidatePath("/chamados/novo");
  if (scope === "equipamento") revalidatePath(EQUIPMENT_PATH);
  if (scope === "insumo") revalidatePath(PRINTING_PATH);
  redirect(`${path}?ok=criado`);
}

export async function updateFormFieldAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("field_id") ?? 0);
  const field = db.prepare("SELECT * FROM form_fields WHERE id = ?").get(id) as
    | FormFieldRow
    | undefined;
  if (!field) redirect(FORM_SCOPE_PATHS.chamado);
  const path = FORM_SCOPE_PATHS[field.scope];

  const label = String(formData.get("label") ?? "").trim();
  if (label.length < 2) redirect(`${path}?erro=dados`);

  // Campos fixos mudam rótulo, dica e largura; tipo e opções são controlados pelo sistema.
  if (field.system) {
    db.prepare("UPDATE form_fields SET label = ?, placeholder = ?, width = ? WHERE id = ?").run(
      label,
      String(formData.get("placeholder") ?? "").trim(),
      fieldWidth(formData.get("width")),
      id,
    );
  } else {
    const type = parseFieldType(formData.get("field_type")) ?? field.field_type;
    const options = type === "select" ? parseFieldOptions(formData.get("options")) : "";
    if (type === "select" && !options) redirect(`${path}?erro=opcoes`);

    db.prepare(
      `UPDATE form_fields
          SET label = ?, field_type = ?, placeholder = ?, required = ?, width = ?
        WHERE id = ?`,
    ).run(
      label,
      type,
      String(formData.get("placeholder") ?? "").trim(),
      formData.get("required") ? 1 : 0,
      fieldWidth(formData.get("width")),
      id,
    );
    saveFieldOptions(db, id, options);
  }

  revalidatePath(path);
  if (field.scope === "chamado") revalidatePath("/chamados/novo");
  if (field.scope === "equipamento") {
    revalidatePath(EQUIPMENT_PATH);
    revalidatePath("/admin/equipamentos/computadores");
    revalidatePath("/admin/equipamentos/smartphones");
    revalidatePath("/admin/equipamentos/outros");
  }
  if (field.scope === "insumo") revalidatePath(PRINTING_PATH);
  redirect(`${path}?ok=salvo`);
}

export async function deleteFormFieldAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("field_id") ?? 0);
  if (!id) redirect(FORM_SCOPE_PATHS.chamado);

  const field = db.prepare("SELECT system, scope FROM form_fields WHERE id = ?").get(id) as
    | { system: number; scope: FormFieldRow["scope"] }
    | undefined;
  if (!field) redirect(FORM_SCOPE_PATHS.chamado);
  const path = FORM_SCOPE_PATHS[field.scope];
  if (field.system) redirect(`${path}?erro=sistema`);

  // Respostas já gravadas: ocultar preserva o histórico e os relatórios.
  const answers = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM ticket_field_values WHERE field_id = ?)
            + (SELECT COUNT(*) FROM equipment_field_values WHERE field_id = ?)
            + (SELECT COUNT(*) FROM supply_field_values WHERE field_id = ?)
            + (SELECT COUNT(*) FROM printer_field_values WHERE field_id = ?) AS total`,
    )
    .get(id, id, id, id) as { total: number };
  if (answers.total > 0) redirect(`${path}?erro=em_uso`);

  db.prepare("DELETE FROM form_fields WHERE id = ?").run(id);

  revalidatePath(path);
  if (field.scope === "chamado") revalidatePath("/chamados/novo");
  if (field.scope === "equipamento") {
    revalidatePath(EQUIPMENT_PATH);
    revalidatePath("/admin/equipamentos/computadores");
    revalidatePath("/admin/equipamentos/smartphones");
    revalidatePath("/admin/equipamentos/outros");
  }
  if (field.scope === "impressora") revalidatePath(PRINTERS_PATH);
  if (field.scope === "insumo") revalidatePath(PRINTING_PATH);
  redirect(`${path}?ok=excluido`);
}

export async function moveFormFieldAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("field_id") ?? 0);
  const direction = formData.get("dir") === "up" ? -1 : 1;
  const current = db.prepare("SELECT scope FROM form_fields WHERE id = ?").get(id) as
    | { scope: FormFieldRow["scope"] }
    | undefined;
  if (!current) return;
  const fields = listFormFields(true, current.scope);
  const index = fields.findIndex((field) => field.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= fields.length) return;

  const update = db.prepare("UPDATE form_fields SET position = ? WHERE id = ?");
  update.run(fields[target].position, fields[index].id);
  update.run(fields[index].position, fields[target].id);

  // Sem redirect: o cliente atualiza os dados e mantém a posição de rolagem.
  const path = FORM_SCOPE_PATHS[current.scope];
  revalidatePath(path);
  if (current.scope === "chamado") revalidatePath("/chamados/novo");
  if (current.scope === "equipamento") revalidatePath(EQUIPMENT_PATH);
  if (current.scope === "impressora") revalidatePath(PRINTERS_PATH);
  if (current.scope === "insumo") revalidatePath(PRINTING_PATH);
}

export async function toggleFormFieldAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("field_id") ?? 0);
  if (!id) redirect(FORM_SCOPE_PATHS.chamado);

  const field = db.prepare("SELECT * FROM form_fields WHERE id = ?").get(id) as
    | FormFieldRow
    | undefined;
  if (!field) redirect(FORM_SCOPE_PATHS.chamado);
  const path = FORM_SCOPE_PATHS[field.scope];

  const locked =
    field.system === 1 &&
    ["subject", "description", "name"].includes(field.field_key);
  if (locked && field.visible === 1) redirect(`${path}?erro=obrigatorio`);

  db.prepare("UPDATE form_fields SET visible = ? WHERE id = ?").run(field.visible ? 0 : 1, id);

  revalidatePath(path);
  if (field.scope === "chamado") revalidatePath("/chamados/novo");
  if (field.scope === "equipamento") {
    revalidatePath(EQUIPMENT_PATH);
    revalidatePath("/admin/equipamentos/computadores");
    revalidatePath("/admin/equipamentos/smartphones");
    revalidatePath("/admin/equipamentos/outros");
  }
  if (field.scope === "impressora") revalidatePath(PRINTERS_PATH);
  if (field.scope === "insumo") revalidatePath(PRINTING_PATH);
  redirect(path);
}

/* ------------------------------------------------------------------ *
 * Insumos de impressão
 * ------------------------------------------------------------------ */

const PRINTING_PATH = "/admin/impressao";
const PRINTING_LIST_PATH = "/admin/impressao/lista";
const PRINTING_MOVEMENTS_PATH = "/admin/impressao/movimentacoes";

/** Mantém o usuário na aba de movimentações quando a ação parte dela. */
function printingReturnPath(formData: FormData): string {
  const returnTo = formData.get("return_to");
  if (returnTo === "movimentacoes") return PRINTING_MOVEMENTS_PATH;
  if (returnTo === "insumos") return PRINTING_LIST_PATH;
  return PRINTING_PATH;
}
const EQUIPMENT_PATH = "/admin/equipamentos";
const EQUIPMENT_LIST_PATH = "/admin/equipamentos/lista";
// As impressoras são gerenciadas na aba de equipamentos.
const PRINTERS_PATH = "/admin/equipamentos/impressoras";

function revalidatePrinting() {
  revalidatePath(PRINTING_PATH);
  revalidatePath(PRINTING_LIST_PATH);
  revalidatePath(EQUIPMENT_PATH);
  revalidatePath(EQUIPMENT_LIST_PATH);
  revalidatePath(PRINTERS_PATH);
  revalidatePath("/relatorios/insumos");
}

function supplyStock(supplyId: number): number {
  const row = getDb()
    .prepare(
      `SELECT COALESCE(SUM(CASE kind WHEN 'entrada' THEN quantity ELSE -quantity END), 0) AS stock
         FROM print_supply_movements WHERE supply_id = ?`,
    )
    .get(supplyId) as { stock: number };
  return row.stock;
}

function parsePrinterKind(value: FormDataEntryValue | null) {
  return PRINTER_KINDS.find((kind) => kind.value === value)?.value ?? null;
}

function parseSupplyCategory(value: FormDataEntryValue | null) {
  return SUPPLY_CATEGORIES.find((category) => category.value === value)?.value ?? null;
}

function parseSupplyUnit(value: FormDataEntryValue | null) {
  return SUPPLY_UNITS.find((unit) => unit.value === value)?.value ?? null;
}

export async function createPrinterAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  const kind = parsePrinterKind(formData.get("printer_kind") ?? formData.get("kind"));
  if (name.length < 2 || !kind) redirect(`${PRINTERS_PATH}?erro=dados&modal=novo`);

  const exists = db
    .prepare(
      "SELECT id FROM equipment WHERE category = 'impressora' AND lower(name) = lower(?)",
    )
    .get(name) as { id: number } | undefined;
  if (exists) redirect(`${PRINTERS_PATH}?erro=duplicado&modal=novo`);

  validateCustomFields("impressora", formData, PRINTERS_PATH);
  const photoPath = (await savePhoto(formData.get("photo"))) ?? "";
  const created = db
    .prepare(
      `INSERT INTO equipment (category, printer_kind, name, asset_tag, type, brand, model, location, status, notes, photo_path, created_at)
       VALUES ('impressora', ?, ?, ?, 'impressora', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      kind,
      name,
      String(formData.get("asset_tag") ?? "").trim(),
      String(formData.get("brand") ?? "").trim(),
      String(formData.get("model") ?? "").trim(),
      String(formData.get("location") ?? "").trim(),
      formData.get("active") ? "em_uso" : "descartado",
      String(formData.get("notes") ?? "").trim(),
      photoPath,
      new Date().toISOString(),
    );

  saveCustomFieldValues(
    db,
    "impressora",
    "printer_field_values",
    "printer_id",
    Number(created.lastInsertRowid),
    formData,
  );

  logActivity({
    kind: "equipamento",
    action: "Cadastro",
    summary: `Impressora cadastrada: ${name}`,
    detail: `Patrimônio: ${String(formData.get("asset_tag") ?? "").trim() || "não informado"}`,
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: Number(created.lastInsertRowid),
    equipmentName: name,
  });

  revalidatePrinting();
  redirect(`${PRINTERS_PATH}?ok=salvo`);
}

export async function updatePrinterAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("printer_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  const kind = parsePrinterKind(formData.get("printer_kind") ?? formData.get("kind"));
  if (!id || name.length < 2 || !kind) {
    redirect(`${PRINTERS_PATH}${id ? `?editar=${id}&erro=dados` : "?erro=dados&modal=novo"}`);
  }

  const exists = db
    .prepare(
      "SELECT id FROM equipment WHERE category = 'impressora' AND lower(name) = lower(?) AND id <> ?",
    )
    .get(name, id) as { id: number } | undefined;
  if (exists) redirect(`${PRINTERS_PATH}?editar=${id}&erro=duplicado`);

  validateCustomFields("impressora", formData, PRINTERS_PATH);
  const current = db
    .prepare("SELECT photo_path FROM equipment WHERE id = ? AND category = 'impressora'")
    .get(id) as { photo_path: string } | undefined;
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  const photoPath = uploadedPhoto ?? (removePhoto ? "" : (current?.photo_path ?? ""));
  if ((uploadedPhoto || removePhoto) && current?.photo_path) removeUpload(current.photo_path);
  db.prepare(
    `UPDATE equipment
        SET printer_kind = ?, name = ?, asset_tag = ?, brand = ?, model = ?, location = ?, status = ?, notes = ?, photo_path = ?
      WHERE id = ? AND category = 'impressora'`,
  ).run(
    kind,
    name,
    String(formData.get("asset_tag") ?? "").trim(),
    String(formData.get("brand") ?? "").trim(),
    String(formData.get("model") ?? "").trim(),
    String(formData.get("location") ?? "").trim(),
    formData.get("active") ? "em_uso" : "descartado",
    String(formData.get("notes") ?? "").trim(),
    photoPath,
    id,
  );

  saveCustomFieldValues(db, "impressora", "printer_field_values", "printer_id", id, formData);

  logActivity({
    kind: "equipamento",
    action: "Edição",
    summary: `Impressora atualizada: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: id,
    equipmentName: name,
  });

  revalidatePrinting();
  redirect(`${PRINTERS_PATH}?ok=salvo`);
}

export async function deletePrinterAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("printer_id") ?? 0);
  if (!id) redirect(PRINTERS_PATH);

  const db = getDb();
  const links = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tickets WHERE equipment_id = ?)
            + (SELECT COUNT(*) FROM print_supply_movements WHERE printer_id = ?) AS total`,
    )
    .get(id, id) as { total: number };
  if (links.total > 0) redirect(`${PRINTERS_PATH}?erro=em_uso`);

  const printer = db.prepare("SELECT name FROM equipment WHERE id = ? AND category = 'impressora'").get(id) as
    | { name: string }
    | undefined;
  db.prepare("DELETE FROM equipment WHERE id = ? AND category = 'impressora'").run(id);

  logActivity({
    kind: "equipamento",
    action: "Exclusão",
    summary: `Impressora excluída: ${printer?.name ?? `#${id}`}`,
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: id,
    equipmentName: printer?.name ?? "",
  });

  revalidatePrinting();
  redirect(`${PRINTERS_PATH}?ok=excluido`);
}

export async function createSupplyAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  const category = parseSupplyCategory(formData.get("category"));
  const unit = parseSupplyUnit(formData.get("unit"));
  const minStock = Number(formData.get("min_stock") ?? 0);
  if (name.length < 2 || !category || !unit || !Number.isInteger(minStock) || minStock < 0) {
    redirect(`${PRINTING_LIST_PATH}?erro=dados&modal=novo`);
  }

  const exists = db
    .prepare("SELECT id FROM print_supplies WHERE lower(name) = lower(?)")
    .get(name) as { id: number } | undefined;
  if (exists) redirect(`${PRINTING_LIST_PATH}?erro=duplicado&modal=novo`);

  validateCustomFields("insumo", formData, PRINTING_LIST_PATH);
  const photoPath = (await savePhoto(formData.get("photo"))) ?? "";
  const created = db
    .prepare(
      `INSERT INTO print_supplies (name, category, unit, min_stock, notes, photo_path, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      name,
      category,
      unit,
      minStock,
      String(formData.get("notes") ?? "").trim(),
      photoPath,
      new Date().toISOString(),
    );

  saveCustomFieldValues(
    db,
    "insumo",
    "supply_field_values",
    "supply_id",
    Number(created.lastInsertRowid),
    formData,
  );

  logActivity({
    kind: "insumo",
    action: "Cadastro",
    summary: `Insumo cadastrado: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePrinting();
  redirect(`${PRINTING_LIST_PATH}?ok=insumo`);
}

export async function updateSupplyAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("supply_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  const category = parseSupplyCategory(formData.get("category"));
  const unit = parseSupplyUnit(formData.get("unit"));
  const minStock = Number(formData.get("min_stock") ?? 0);
  if (!id || name.length < 2 || !category || !unit || !Number.isInteger(minStock) || minStock < 0) {
    redirect(`${PRINTING_LIST_PATH}${id ? `?editar=${id}&erro=dados` : "?erro=dados&modal=novo"}`);
  }

  const exists = db
    .prepare("SELECT id FROM print_supplies WHERE lower(name) = lower(?) AND id <> ?")
    .get(name, id) as { id: number } | undefined;
  if (exists) redirect(`${PRINTING_LIST_PATH}?editar=${id}&erro=duplicado`);

  validateCustomFields("insumo", formData, PRINTING_LIST_PATH);
  const current = db.prepare("SELECT photo_path FROM print_supplies WHERE id = ?").get(id) as
    | { photo_path: string }
    | undefined;
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  const photoPath = uploadedPhoto ?? (removePhoto ? "" : (current?.photo_path ?? ""));
  if ((uploadedPhoto || removePhoto) && current?.photo_path) removeUpload(current.photo_path);
  db.prepare(
    `UPDATE print_supplies SET name = ?, category = ?, unit = ?, min_stock = ?, notes = ?, photo_path = ?
      WHERE id = ?`,
  ).run(
    name,
    category,
    unit,
    minStock,
    String(formData.get("notes") ?? "").trim(),
    photoPath,
    id,
  );

  saveCustomFieldValues(db, "insumo", "supply_field_values", "supply_id", id, formData);

  logActivity({
    kind: "insumo",
    action: "Edição",
    summary: `Insumo atualizado: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePrinting();
  redirect(`${PRINTING_LIST_PATH}?ok=insumo`);
}

export async function deleteSupplyAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const db = getDb();
  const id = Number(formData.get("supply_id") ?? 0);
  if (!id) redirect(PRINTING_LIST_PATH);

  const used = db
    .prepare("SELECT COUNT(*) AS total FROM print_supply_movements WHERE supply_id = ?")
    .get(id) as { total: number };
  if (used.total > 0) redirect(`${PRINTING_LIST_PATH}?erro=movimentacoes`);

  const supply = db.prepare("SELECT name FROM print_supplies WHERE id = ?").get(id) as
    | { name: string }
    | undefined;
  db.prepare("DELETE FROM print_supplies WHERE id = ?").run(id);

  logActivity({
    kind: "insumo",
    action: "Exclusão",
    summary: `Insumo excluído: ${supply?.name ?? `#${id}`}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePrinting();
  redirect(`${PRINTING_LIST_PATH}?ok=excluido`);
}

export async function createSupplyMovementAction(formData: FormData): Promise<void> {
  const user = await requireAdmin();
  const db = getDb();
  const supplyId = Number(formData.get("supply_id") ?? 0);
  const kind = MOVEMENT_KINDS.find((option) => option.value === formData.get("kind"))?.value;
  const quantity = Number(formData.get("quantity") ?? 0);
  const printerId = Number(formData.get("printer_id") ?? 0) || null;
  const back = printingReturnPath(formData);
  if (!supplyId || !kind || !Number.isInteger(quantity) || quantity <= 0) {
    redirect(`${back}?erro=dados`);
  }

  const supply = db.prepare("SELECT id, name FROM print_supplies WHERE id = ?").get(supplyId) as
    | { id: number; name: string }
    | undefined;
  if (!supply) redirect(`${back}?erro=dados`);

  let printerName = "";
  if (printerId) {
    const printer = db
      .prepare("SELECT id, name FROM equipment WHERE id = ? AND category = 'impressora'")
      .get(printerId) as { id: number; name: string } | undefined;
    if (!printer) redirect(`${back}?erro=dados`);
    printerName = printer.name;
  }

  if (kind === "saida" && quantity > supplyStock(supplyId)) {
    redirect(`${back}?erro=estoque`);
  }

  db.prepare(
    `INSERT INTO print_supply_movements (supply_id, printer_id, kind, quantity, actor_id, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    supplyId,
    printerId,
    kind,
    quantity,
    user.id,
    String(formData.get("notes") ?? "").trim(),
    new Date().toISOString(),
  );

  logActivity({
    kind: "estoque",
    action: kind === "entrada" ? "Entrada de estoque" : "Saída de estoque",
    summary: `${kind === "entrada" ? "Entrada" : "Saída"} de ${quantity} ${supply.name}`,
    detail: printerName ? `Impressora: ${printerName}` : "",
    actorId: user.id,
    actorName: user.name,
    equipmentId: printerId,
    equipmentName: printerName,
  });

  revalidatePrinting();
  redirect(`${back}?ok=movimentacao`);
}

/**
 * Desfaz uma movimentação sem apagar o histórico: cria o lançamento inverso
 * (entrada vira saída e vice-versa) e marca o original como desfeito.
 */
export async function undoSupplyMovementAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("movement_id") ?? 0);
  const back = printingReturnPath(formData);
  if (!id) redirect(back);

  const db = getDb();
  const movement = db
    .prepare(
      `SELECT m.id, m.supply_id, m.printer_id, m.kind, m.quantity, m.notes,
              m.reversed_at, m.reversal_of_id, s.name AS supply_name
         FROM print_supply_movements m JOIN print_supplies s ON s.id = m.supply_id
        WHERE m.id = ?`,
    )
    .get(id) as
    | {
        id: number;
        supply_id: number;
        printer_id: number | null;
        kind: string;
        quantity: number;
        notes: string;
        reversed_at: string | null;
        reversal_of_id: number | null;
        supply_name: string;
      }
    | undefined;
  if (!movement) redirect(`${back}?erro=dados`);
  if (movement.reversal_of_id || movement.reversed_at) {
    redirect(`${back}?erro=desfeita`);
  }

  const inverseKind = movement.kind === "entrada" ? "saida" : "entrada";
  if (inverseKind === "saida" && movement.quantity > supplyStock(movement.supply_id)) {
    redirect(`${back}?erro=estoque_desfazer`);
  }

  const now = new Date().toISOString();
  let inverseId = 0;
  db.exec("BEGIN");
  try {
    const result = db
      .prepare(
        `INSERT INTO print_supply_movements
           (supply_id, printer_id, kind, quantity, actor_id, notes, reversal_of_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        movement.supply_id,
        movement.printer_id,
        inverseKind,
        movement.quantity,
        admin.id,
        `Desfazer da movimentação #${movement.id}${movement.notes ? ` · ${movement.notes}` : ""}`,
        movement.id,
        now,
      );
    inverseId = Number(result.lastInsertRowid);
    db.prepare(
      "UPDATE print_supply_movements SET reversed_at = ?, reversed_by_id = ? WHERE id = ?",
    ).run(now, inverseId, movement.id);

    logActivity({
      kind: "estoque",
      action: "Desfazer movimentação",
      summary: `Movimentação #${movement.id} desfeita: ${movement.quantity} ${movement.supply_name}`,
      detail: `Lançamento compensatório #${inverseId}: ${
        inverseKind === "entrada" ? "entrada" : "saída"
      } de ${movement.quantity}.`,
      actorId: admin.id,
      actorName: admin.name,
    });
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    redirect(`${back}?erro=desfazer`);
  }

  revalidatePrinting();
  redirect(`${back}?ok=desfeito`);
}

/**
 * Liga ou desliga a análise de chamados por IA. Só o administrador altera a
 * preferência; a chave do provedor continua vindo apenas do ambiente do servidor.
 */
export async function setAiTriageAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const enabled = String(formData.get("enabled") ?? "") === "1";

  setSetting(AI_TRIAGE_SETTING, enabled ? "1" : "0");
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: `Análise de chamados por IA ${enabled ? "ativada" : "desativada"}`,
    detail: `Preferência alterada por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath("/admin/configuracoes");
  revalidatePath("/chamados/novo");
  revalidatePath("/chamados");
  revalidatePath("/");
  redirect(`/admin/configuracoes?ok=${enabled ? "ativada" : "desativada"}`);
}
