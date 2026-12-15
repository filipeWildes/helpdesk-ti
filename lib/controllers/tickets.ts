"use server";

/**
 * Ações de chamados: abertura, revisão, mensagens, atendimento, exclusão e rascunhos.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireUser } from "../auth";
import { branchScope, canAccessBranch } from "../branch-scope";
import { formReturnPath, withQuery } from "../return-path";
import {
  EMAIL_INBOX_PATH,
  TEAMS_DRAFTS_PATH,
  TEAMS_INBOX_PATH,
  WHATSAPP_DRAFTS_PATH,
  WHATSAPP_INBOX_PATH,
} from "../routes";
import { getDb } from "../db";
import { findFormOption, getTicket, listChannels, listEquipment, listEquipmentByUser, listFormFields, listPriorities, listTicketAttachments, markTicketViewed, markTicketMessagesRead, optionName, purgeTicket, restoreDeletedTicket } from "../queries";
import { logActivity } from "../activity";
import { removeUpload, saveAttachments } from "../uploads";
import { requestHost } from "../request-host";
import { createTicketDraft, deleteTicketDraft, deleteUserDrafts, getTicketDraft, markTicketDraftSaved, restoreTicketDraft, trashTicketDraft, updateTicketDraftPayload, type TicketDraftPayload } from "../ticket-drafts";
import {
  classifyTicketText,
  describeIntake,
  parseIntakeAnalysis,
  reviseTicketDescription,
  type TicketIntake,
} from "../ticket-intake";
import { OPEN_STATUSES, STATUS_LABELS, ticketCode, uploadPublicPath, type Role, type TeamRow, type TicketStatus } from "../types";

function refreshTicketViews(ticketId: number) {
  revalidatePath("/");
  revalidatePath("/chamados");
  revalidatePath(`/chamados/${ticketId}`);
  // O contador de “Chamados” do painel lateral vem do layout da aplicação:
  // sem revalidar o layout ele continua com o total antigo após abrir um chamado.
  revalidatePath("/", "layout");
}

/** Filial com o técnico responsável (somente equipe ativa), usada na atribuição automática. */
function branchWithTechnician(branchId: number) {
  return getDb()
    .prepare(
      `SELECT b.id, b.name, t.id AS technician_id, t.name AS technician_name
         FROM branches b
         LEFT JOIN users t ON t.id = b.technician_id AND t.active = 1
        WHERE b.id = ?`,
    )
    .get(branchId) as
    | { id: number; name: string; technician_id: number | null; technician_name: string | null }
    | undefined;
}

export async function markTicketViewedAction(ticketId: number): Promise<void> {
  const user = await requireUser();
  const ticket = getTicket(Number(ticketId));
  if (!ticket) return;
  // Técnico só registra leitura de chamados das filiais pelas quais responde.
  if (!canAccessBranch(user, ticket.branch_id)) return;
  // Abrir o chamado encerra a faixa de alerta de respostas da equipe.
  markTicketMessagesRead(user.id, ticket.id);
  revalidatePath("/", "layout");
  // A leitura é registrada para todos os papéis: o solicitante também deixa de
  // ver o próprio chamado como novo na lista depois de abri-lo.
  const firstRead = markTicketViewed(user.id, ticket.id);
  revalidatePath("/chamados");
  revalidatePath(`/chamados/${ticket.id}`);
  revalidatePath("/", "layout");
  if (user.role === "solicitante") return;
  if (!firstRead) return;

  // Primeira leitura pela equipe: o chamado que ainda estava aguardando triagem
  // passa para “Em andamento”, sem mexer no que já foi assumido ou respondido.
  if (ticket.status === "aberto") {
    const now = new Date().toISOString();
    getDb()
      .prepare("UPDATE tickets SET status = 'em_andamento', updated_at = ? WHERE id = ?")
      .run(now, ticket.id);
    getDb()
      .prepare(
        "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'status', ?, ?)",
      )
      .run(
        ticket.id,
        user.id,
        `Status alterado para Em andamento na primeira leitura de ${user.name}`,
        now,
      );
    revalidatePath(`/chamados/${ticket.id}`);
    revalidatePath("/chamados");
    revalidatePath("/", "layout");
  }

  logActivity({
    kind: "chamado",
    action: "Leitura de chamado",
    summary: `${user.name} leu o chamado ${ticketCode(ticket.id)}: ${ticket.subject}`,
    detail: `Chamado marcado como visualizado pela leitura de ${user.name}.`,
    actorId: user.id,
    actorName: user.name,
    ticketId: ticket.id,
  });
}

/** Reaproveita a análise do rascunho ao editar, sem chamar a IA de novo. */
function intakeFromDraft(payload: TicketDraftPayload): TicketIntake {
  return {
    subject: payload.subject,
    categoryId: payload.categoryId,
    categoryName: payload.categoryName,
    prioritySlug: payload.priority,
    priorityName: payload.analysis?.priorityName ?? payload.priority,
    criticality: "media",
    teamId: payload.teamId,
    teamName: payload.teamName,
    equipmentId: payload.equipmentId,
    equipmentName: payload.equipmentName,
    branchId: payload.branchId,
    branchName: payload.branchName,
    source: payload.analysis?.source ?? "local",
    provider: (payload.analysis?.provider as TicketIntake["provider"]) ?? null,
    confidence: payload.analysis?.confidence ?? 0,
    reasons: payload.analysis?.reasons ?? [],
    purchaseAmount: null,
    create: true,
  };
}

export async function createTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const staff = user.role === "admin" || user.role === "agente";
  const db = getDb();

  // Edição de um rascunho já analisado: o formulário só atualiza os dados e a
  // classificação existente; nada é reenviado à IA.
  const editingDraftId = Number(formData.get("draft_id") ?? 0);
  const editingDraft = editingDraftId ? getTicketDraft(editingDraftId) : undefined;

  const typedSubject = String(formData.get("subject") ?? "").trim();
  const typedDescription = String(formData.get("description") ?? "").trim();
  // Revisão opcional do relato pela IA: o texto revisado é o que segue para a
  // confirmação, onde o solicitante lê e aprova antes de enviar.
  const revision =
    !editingDraft &&
    String(formData.get("revise_with_ai") ?? "") === "1" &&
    typedDescription.length >= 10
      ? await reviseTicketDescription(typedDescription)
      : { text: typedDescription, revised: false };
  const description = revision.text;
  const priorities = listPriorities();
  const channels = listChannels();
  // Quem abre pelo site entra pelo canal do portal; a equipe pode apontar outro.
  const portalChannel =
    channels.find((option) => option.slug === "portal" || /portal|site|web/i.test(option.name)) ??
    channels[0];
  const channel = staff
    ? findFormOption("canal", String(formData.get("channel") ?? "")) ?? portalChannel
    : portalChannel;

  if (!channel) redirect("/chamados/novo?erro=config");
  if (description.length < 10) redirect("/chamados/novo?erro=dados");

  // O solicitante pode digitar só o relato: título, categoria, criticidade,
  // prioridade, fila e equipamento são enquadrados a partir do texto.
  const ticketScope = branchScope(user);
  const allowedEquipment = staff
    ? listEquipment(ticketScope ? { branchIds: ticketScope } : undefined)
    : listEquipmentByUser(user.id);
  // Modal aberto por “Gerar chamado” de uma entrada de e-mail/Teams: a análise
  // da IA já veio pronta do formulário e não precisa ser refeita no envio.
  const prefilledIntake =
    parseIntakeAnalysis(String(formData.get("intake_analysis") ?? "")) ??
    (editingDraft && editingDraft.createdBy === user.id
      ? intakeFromDraft(editingDraft.payload)
      : null);
  const intake =
    prefilledIntake ??
    (await classifyTicketText(description, {
      equipment: allowedEquipment,
      requesterName: user.name,
    }));
  // Origem da entrada (remetente e canal) e vínculo com a mensagem lida.
  const intakeNote = String(formData.get("intake_note") ?? "").trim().slice(0, 300);
  const intakeItemId = Number(formData.get("intake_item") ?? 0) || null;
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
    .prepare("SELECT name, sector_id, branch_id FROM users WHERE id = ?")
    .get(requesterId) as
    | { name: string; sector_id: number | null; branch_id: number | null }
    | undefined;
  let sectorId: number | null = null;
  if (staff && requestedSector) {
    const sector = db.prepare("SELECT id FROM sectors WHERE id = ?").get(requestedSector);
    if (sector) sectorId = requestedSector;
  }
  // Administrador e técnico começam sem setor; o setor só entra quando escolhido
  // na abertura (o solicitante continua herdando o setor do próprio cadastro).
  if (!sectorId && !staff) sectorId = requester?.sector_id ?? null;

  // Filial: o chamado pertence à filial de quem o abriu (o solicitante escolhido
  // no cadastro). A escolha manual da equipe continua valendo quando informada.
  const requestedBranch = Number(formData.get("branch_id") ?? 0) || 0;
  // A filial citada no relato não define o vínculo: vale a do solicitante.
  const branch =
    (requestedBranch ? branchWithTechnician(requestedBranch) : undefined) ??
    (requester?.branch_id ? branchWithTechnician(requester.branch_id) : undefined);
  const branchId = branch?.id ?? null;
  const branchName = branch?.name ?? "";

  // Equipamento precisa existir; solicitante vincula o próprio ou um item sem responsável.
  const resolveEquipment = (id: number) => {
    if (!id) return undefined;
    const row = db
      .prepare("SELECT id, name, user_id, branch_id FROM equipment WHERE id = ?")
      .get(id) as
      | { id: number; name: string; user_id: number | null; branch_id: number | null }
      | undefined;
    if (!row) return undefined;
    if (staff) return canAccessBranch(user, row.branch_id) ? row : undefined;
    return row.user_id === user.id || row.user_id === null ? row : undefined;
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
  // Reenvio a partir de um rascunho descartado: reaproveita os anexos já
  // enviados quando o usuário não escolheu novos arquivos.
  const previousDraftId = Number(formData.get("draft_id") ?? 0) || 0;
  const previousDraft = previousDraftId ? getTicketDraft(previousDraftId) : undefined;
  const reusableDraft =
    previousDraft && previousDraft.createdBy === user.id ? previousDraft : undefined;
  const uploaded = await saveAttachments(formData.getAll("attachments"));
  const attachments = uploaded.length ? uploaded : (reusableDraft?.attachments ?? []);
  if (reusableDraft) {
    // Só os temporários saem: os rascunhos salvos de propósito continuam na lista.
    deleteUserDrafts(user.id, {
      removeFiles: true,
      keepDraftId: reusableDraft.id,
      onlyUnsaved: true,
    });
    // O rascunho anterior sai do banco, mas os arquivos reaproveitados ficam.
    deleteTicketDraft(reusableDraft.id, { removeFiles: false });
  } else {
    deleteUserDrafts(user.id, { removeFiles: true, onlyUnsaved: true });
  }
  const requesterHost = await requestHost();
  const draftId = createTicketDraft({
    createdBy: user.id,
    requesterId,
    // Rascunho que veio da lista continua salvo; o da revisão é temporário.
    saved: reusableDraft?.saved ?? false,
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
      branchId,
      branchName,
      createdDetail: `${intakeNote ? `${intakeNote} · ` : ""}${team?.name ?? "Sem fila"} · ${describeIntake(intake)}${
        intake.reasons.length ? ` · ${intake.reasons.slice(0, 2).join(" ")}` : ""
      }${revision.revised ? " · Texto revisado pela IA a pedido do solicitante" : ""}`,
      customValues,
      aiRevised: revision.revised,
      requesterHost,
      intakeItemId,
      // A confirmação do chamado mostra de qual I.A. veio a análise e o que ela
      // enquadrou, antes do envio.
      analysis: {
        source: intake.source,
        provider: intake.provider,
        criticality: intake.criticality,
        priorityName: intake.priorityName,
        categoryName: intake.categoryName,
        teamName: intake.teamName,
        equipmentName: intake.equipmentName,
        branchName: intake.branchName,
        confidence: intake.confidence,
        reasons: intake.reasons.slice(0, 4),
      },
    },
    attachments,
  });

  revalidatePath("/chamados");
  revalidatePath("/chamados/novo");
  // A revisão abre em modal sobre a tela de onde a abertura começou: a lista de
  // chamados ou a lista de rascunhos, sem trocar o fundo do modal.
  const fromDrafts = String(formData.get("return_to") ?? "") === "rascunhos";
  // Modal aberto em outra tela (início, painel): a origem segue na URL para o
  // fluxo de revisão e envio terminar de volta nela.
  const origin = formReturnPath(formData);
  const originParam =
    origin && origin !== "/chamados" ? `&retorno=${encodeURIComponent(origin)}` : "";
  redirect(
    fromDrafts
      ? `/chamados/rascunhos?rascunho=${draftId}${originParam}`
      : `/chamados?rascunho=${draftId}${originParam}`,
  );
}

/** Confirma a revisão: cria o chamado, copia os anexos e envia para a fila. */

export async function confirmTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const draftId = Number(formData.get("draft_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (!draft || draft.createdBy !== user.id) redirect("/chamados");

  const payload = { ...draft.payload };
  const db = getDb();
  // A equipe pode trocar o solicitante na própria confirmação: o seletor envia
  // `requester_id` junto com o chamado, então o nome e o setor seguem a pessoa
  // escolhida sem reabrir o formulário — e sem fechar o modal ao escolher.
  const pickedRequesterId = Number(formData.get("requester_id") ?? 0);
  if (
    user.role !== "solicitante" &&
    pickedRequesterId &&
    pickedRequesterId !== payload.requesterId
  ) {
    const requester = db
      .prepare("SELECT id, name, sector_id FROM users WHERE id = ?")
      .get(pickedRequesterId) as
      | { id: number; name: string; sector_id: number | null }
      | undefined;
    if (requester) {
      const sector = requester.sector_id
        ? (db.prepare("SELECT name FROM sectors WHERE id = ?").get(requester.sector_id) as
            | { name: string }
            | undefined)
        : undefined;
      payload.requesterId = requester.id;
      payload.requesterName = requester.name;
      payload.sectorId = requester.sector_id ?? null;
      payload.sectorName = sector?.name ?? "";
    }
  }
  const priorityOptions = listPriorities();
  const priority =
    priorityOptions.find((item) => item.slug === payload.priority) ?? priorityOptions[0];
  // O canal é decidido na abertura: quem usa o site entra pelo portal, mesmo que
  // o rascunho antigo tenha sido gravado com outro canal.
  const channelOptions = listChannels();
  const portalChannel =
    channelOptions.find(
      (option) => option.slug === "portal" || /portal|site|web/i.test(option.name),
    ) ?? channelOptions[0];
  const channel =
    (user.role === "solicitante" ? portalChannel : undefined) ??
    findFormOption("canal", payload.channel) ??
    channelOptions[0];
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

  // A filial escolhida na abertura vale para o chamado. Rascunhos antigos, sem
  // filial gravada, herdam a filial atual do solicitante. Quando a filial tem
  // técnico responsável, o chamado já nasce atribuído a ele.
  const fallbackBranchId =
    payload.branchId != null
      ? payload.branchId
      : ((
          db.prepare("SELECT branch_id FROM users WHERE id = ?").get(payload.requesterId) as
            | { branch_id: number | null }
            | undefined
        )?.branch_id ?? null);
  const branch = fallbackBranchId ? branchWithTechnician(fallbackBranchId) : undefined;
  const branchId = branch?.id ?? null;
  const autoAssigneeId = branch?.technician_id ?? null;
  const initialStatus = autoAssigneeId ? "em_andamento" : "aberto";

  const result = db
    .prepare(
      `INSERT INTO tickets (
         subject, description, status, priority, channel, requester_id, assignee_id,
         team_id, category_id, equipment_id, sector_id, branch_id, created_at, updated_at,
         requester_host, due_response_at, due_resolution_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      payload.subject,
      payload.description,
      initialStatus,
      priority.slug,
      channel.slug,
      payload.requesterId,
      autoAssigneeId,
      payload.teamId,
      payload.categoryId,
      payload.equipmentId,
      payload.sectorId,
      branchId,
      createdAt,
      createdAt,
      payload.requesterHost ?? "",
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

  // Atribuição automática pela filial: fica registrada no histórico do chamado.
  if (autoAssigneeId) {
    db.prepare(
      "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, NULL, 'atribuicao', ?, ?)",
    ).run(
      ticketId,
      `Chamado atribuído automaticamente a ${branch?.technician_name ?? "técnico da filial"} · filial ${branch?.name ?? "—"}`,
      createdAt,
    );
  }

  const existingFields = new Set(listFormFields(false).map((field) => field.id));
  const insertFieldValue = db.prepare(
    "INSERT INTO ticket_field_values (ticket_id, field_id, value) VALUES (?, ?, ?)",
  );
  for (const item of payload.customValues) {
    if (existingFields.has(item.fieldId)) insertFieldValue.run(ticketId, item.fieldId, item.value);
  }

  // A entrada do Microsoft 365 que originou o chamado fica ligada a ele, para a
  // caixa de entrada mostrar o número do chamado em vez do botão.
  if (payload.intakeItemId) {
    db.prepare(
      "UPDATE microsoft_intake_items SET ticket_id = ?, skipped_reason = '' WHERE id = ? AND user_id = ?",
    ).run(ticketId, payload.intakeItemId, user.id);
    revalidatePath(EMAIL_INBOX_PATH);
    revalidatePath(TEAMS_INBOX_PATH);
    revalidatePath(WHATSAPP_INBOX_PATH);
    revalidatePath(TEAMS_DRAFTS_PATH);
    revalidatePath(WHATSAPP_DRAFTS_PATH);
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
  // Ação iniciada na tela de rascunhos retorna para ela depois do envio. Quando
  // o modal foi aberto em outra tela, volta para a página de origem.
  const origin = formReturnPath(formData);
  redirect(
    origin ??
      (String(formData.get("return_to") ?? "") === "rascunhos"
        ? "/chamados/rascunhos"
        : "/chamados"),
  );
}

/**
 * Volta do resumo para o formulário, mantendo tudo preenchido como estava.
 * O rascunho e os anexos só são apagados quando o chamado é realmente enviado
 * ou quando o formulário é reenviado com novos dados.
 */

export async function discardTicketDraftAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const draftId = Number(formData.get("draft_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (!draft || draft.createdBy !== user.id) redirect("/chamados?novo=1");
  revalidatePath("/chamados");
  // O formulário reaberto mantém a tela de origem do modal, se houver.
  const origin = formReturnPath(formData);
  redirect(
    withQuery(
      `/chamados?editar=${draft.id}`,
      origin ? `retorno=${encodeURIComponent(origin)}` : "",
    ),
  );
}

/**
 * Troca o solicitante pelo seletor da confirmação: atualiza o rascunho com o
 * nome e o setor da pessoa escolhida e reabre a revisão, sem passar pela edição
 * do chamado. O nome, o setor e a filial do chamado seguem a pessoa escolhida.
 */
export async function updateDraftRequesterAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.role === "solicitante") redirect("/chamados");
  const draftId = Number(formData.get("draft_id") ?? 0);
  const requesterId = Number(formData.get("requester_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (!draft || draft.createdBy !== user.id) redirect("/chamados");

  const base = String(formData.get("base_path") ?? "/chamados").startsWith("/chamados/rascunhos")
    ? "/chamados/rascunhos"
    : "/chamados";
  const retorno = String(formData.get("retorno") ?? "");

  const requester = getDb()
    .prepare("SELECT id, name, sector_id FROM users WHERE id = ?")
    .get(requesterId) as { id: number; name: string; sector_id: number | null } | undefined;

  if (requester && requester.id !== draft.payload.requesterId) {
    const sector = requester.sector_id
      ? (getDb().prepare("SELECT name FROM sectors WHERE id = ?").get(requester.sector_id) as
          | { name: string }
          | undefined)
      : undefined;
    updateTicketDraftPayload(draft.id, {
      ...draft.payload,
      requesterId: requester.id,
      requesterName: requester.name,
      sectorId: requester.sector_id ?? null,
      sectorName: sector?.name ?? "",
    });
  }

  revalidatePath(base);
  redirect(
    `${base}?rascunho=${draft.id}${retorno ? `&retorno=${encodeURIComponent(retorno)}` : ""}`,
  );
}

/**
 * Mantém o rascunho salvo e leva o solicitante para a aba de rascunhos, onde
 * ele pode continuar depois. Nada é enviado à equipe.
 */

export async function saveTicketDraftAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const draftId = Number(formData.get("draft_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (!draft || draft.createdBy !== user.id) redirect("/chamados");
  // A partir daqui o rascunho fica gravado no banco e aparece na lista de rascunhos.
  markTicketDraftSaved(draft.id);
  logActivity({
    kind: "chamado",
    action: "Rascunho salvo",
    summary: `Rascunho de chamado salvo: ${draft.payload.subject}`,
    detail: `Solicitante: ${draft.payload.requesterName} · ${draft.payload.teamName} · anexos: ${draft.attachments.length} · nada foi enviado à equipe.`,
    actorId: user.id,
    actorName: user.name,
    userId: draft.requesterId,
    userName: draft.payload.requesterName,
    teamId: draft.payload.teamId,
    teamName: draft.payload.teamName,
    equipmentId: draft.payload.equipmentId,
    equipmentName: draft.payload.equipmentName,
    priority: draft.payload.priority,
  });
  revalidatePath("/chamados/rascunhos");
  revalidatePath(TEAMS_DRAFTS_PATH);
  revalidatePath(WHATSAPP_DRAFTS_PATH);
  // Fechou a revisão: volta para a tela onde o modal abriu (lista ou rascunhos).
  redirect(formReturnPath(formData) ?? "/chamados/rascunhos");
}

/**
 * Exclusão a pedido do próprio solicitante: o chamado sai da visão dele, mas o
 * registro continua no banco para a equipe, fechado e marcado como excluído.
 * Mensagens, anexos e histórico são preservados, e o log geral guarda a ação.
 */

export async function deleteOwnTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados");
  // Só o solicitante dono do chamado pode apagá-lo; a equipe não usa esta ação.
  if (ticket.requester_id !== user.id) redirect("/chamados");
  if (ticket.deleted_by_requester) redirect("/chamados");

  const db = getDb();
  const attachments = listTicketAttachments(ticket.id);
  const now = new Date().toISOString();

  // Exclusão lógica: fecha o chamado e marca a exclusão sem apagar nada.
  db.prepare(
    `UPDATE tickets
        SET status = 'excluido',
            deleted_by_requester = 1,
            deleted_at = ?,
            deleted_by = ?,
            resolved_at = COALESCE(resolved_at, ?),
            closed_at = ?,
            updated_at = ?
      WHERE id = ?`,
  ).run(now, user.id, now, now, now, ticket.id);

  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'alteracao', ?, ?)",
  ).run(
    ticket.id,
    user.id,
    "Chamado excluído pelo solicitante · fechado e mantido no banco para a equipe (mensagens, anexos e histórico preservados)",
    now,
  );

  logActivity({
    kind: "chamado",
    action: "Exclusão pelo solicitante",
    summary: `Chamado excluído pelo solicitante e fechado: ${ticket.subject}`,
    detail: `Solicitante: ${user.name} · ${ticket.team_name ?? "Sem fila"} · registro mantido no banco · anexos preservados: ${attachments.length} · origem: ${ticket.requester_host || "não registrada"}`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
    ticketId: ticket.id,
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority: ticket.priority,
  });

  revalidatePath("/chamados");
  revalidatePath(`/chamados/${ticket.id}`);
  revalidatePath("/", "layout");
  redirect("/chamados");
}

/**
 * Exclusão pela equipe: o chamado sai das listas ativas e vai para a caixa de
 * excluídos, de onde o administrador pode restaurá-lo ou apagá-lo de vez.
 * Mensagens, anexos e histórico são preservados, e o log geral guarda a ação.
 */

export async function deleteTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.role === "solicitante") redirect("/chamados");
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados/excluidos?erro=nao-encontrado");
  if (!canAccessBranch(user, ticket.branch_id)) redirect("/chamados");
  // O técnico só exclui o chamado que assumiu, como em qualquer finalização.
  if (user.role === "agente" && ticket.assignee_id !== user.id) {
    redirect(`/chamados/${ticketId}?erro=assumir`);
  }
  // Já excluído: nada a fazer, apenas devolve a caixa de excluídos.
  if (ticket.deleted_by_requester) redirect("/chamados/excluidos?ok=movido");

  const now = new Date().toISOString();
  const attachments = listTicketAttachments(ticket.id);
  const db = getDb();

  // Exclusão lógica: fecha o chamado e marca a exclusão sem apagar nada.
  db.prepare(
    `UPDATE tickets
        SET status = 'excluido',
            deleted_by_requester = 1,
            deleted_at = ?,
            deleted_by = ?,
            resolved_at = COALESCE(resolved_at, ?),
            closed_at = ?,
            updated_at = ?
      WHERE id = ?`,
  ).run(now, user.id, now, now, now, ticket.id);

  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'alteracao', ?, ?)",
  ).run(
    ticket.id,
    user.id,
    `Chamado excluído pela equipe · movido para a caixa de excluídos (excluído por ${user.name}); mensagens, anexos e histórico preservados`,
    now,
  );

  logActivity({
    kind: "chamado",
    action: "Exclusão pela equipe",
    summary: `Chamado excluído pela equipe e movido para Excluídos: ${ticket.subject}`,
    detail: `Excluído por: ${user.name} · ${ticket.team_name ?? "Sem fila"} · registro mantido na caixa de excluídos · anexos preservados: ${attachments.length}`,
    actorId: user.id,
    actorName: user.name,
    ticketId: ticket.id,
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority: ticket.priority,
  });

  refreshTicketViews(ticket.id);
  revalidatePath("/chamados/excluidos");
  redirect("/chamados/excluidos?ok=movido");
}

/**
 * Restaura um chamado da caixa de excluídos: ele volta a ficar ativo para o
 * solicitante e para a equipe, com mensagens, anexos e histórico intactos.
 */
export async function restoreTicketAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket || !ticket.deleted_by_requester) {
    redirect("/chamados/excluidos?erro=nao-encontrado");
  }
  if (!restoreDeletedTicket(ticket.id)) {
    redirect("/chamados/excluidos?erro=nao-encontrado");
  }

  const now = new Date().toISOString();
  getDb()
    .prepare(
      "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'alteracao', ?, ?)",
    )
    .run(
      ticket.id,
      admin.id,
      `Chamado restaurado pela equipe · saiu da caixa de excluídos e voltou a ficar ativo (restaurado por ${admin.name})`,
      now,
    );

  logActivity({
    kind: "chamado",
    action: "Restauração de chamado",
    summary: `Chamado restaurado e reaberto: ${ticket.subject}`,
    detail: `Restaurado por ${admin.name} · mensagens, anexos e histórico preservados.`,
    actorId: admin.id,
    actorName: admin.name,
    ticketId: ticket.id,
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority: ticket.priority,
  });

  refreshTicketViews(ticket.id);
  revalidatePath("/chamados/excluidos");
  redirect("/chamados/excluidos?ok=restaurado");
}

/**
 * Exclui um chamado em definitivo: o registro sai do banco com mensagens,
 * anexos e histórico, e os arquivos dos anexos são apagados de `data/uploads`.
 */
export async function purgeTicketAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket || !ticket.deleted_by_requester) {
    redirect("/chamados/excluidos?erro=nao-encontrado");
  }

  const attachments = listTicketAttachments(ticket.id);
  if (!purgeTicket(ticket.id)) {
    redirect("/chamados/excluidos?erro=nao-encontrado");
  }
  for (const attachment of attachments) {
    removeUpload(uploadPublicPath(attachment.stored_name));
  }

  logActivity({
    kind: "chamado",
    action: "Exclusão definitiva",
    summary: `Chamado excluído em definitivo: ${ticket.subject}`,
    detail: `Excluído por ${admin.name} · ${ticketCode(ticket.id)} · anexos apagados: ${attachments.length} · o registro não existe mais no banco.`,
    actorId: admin.id,
    actorName: admin.name,
    ticketId: ticket.id,
    teamId: ticket.team_id,
    teamName: ticket.team_name ?? "Sem fila",
    priority: ticket.priority,
  });

  refreshTicketViews(ticket.id);
  revalidatePath("/chamados/excluidos");
  redirect("/chamados/excluidos?ok=excluido");
}

/**
 * Exclusão a pedido do próprio autor: o rascunho sai da lista e passa para a
 * lixeira, na aba Rascunhos Excluídos. Nada é apagado ainda.
 */

export async function deleteTicketDraftAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const draftId = Number(formData.get("draft_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (!draft || draft.createdBy !== user.id) redirect("/chamados/rascunhos");
  logActivity({
    kind: "chamado",
    action: "Rascunho movido para a lixeira",
    summary: `Rascunho de chamado movido para a lixeira: ${draft.payload.subject}`,
    detail: `Solicitante: ${draft.payload.requesterName} · ${draft.payload.teamName} · anexos preservados: ${draft.attachments.length} · pode ser restaurado na aba Rascunhos Excluídos.`,
    actorId: user.id,
    actorName: user.name,
    userId: draft.requesterId,
    userName: draft.payload.requesterName,
    teamId: draft.payload.teamId,
    teamName: draft.payload.teamName,
    equipmentId: draft.payload.equipmentId,
    equipmentName: draft.payload.equipmentName,
    priority: draft.payload.priority,
  });
  trashTicketDraft(draft.id);
  const origin = formReturnPath(formData);
  revalidatePath("/chamados/rascunhos");
  revalidatePath("/chamados/excluidos/rascunhos");
  revalidatePath("/chamados/excluidos");
  revalidatePath(TEAMS_DRAFTS_PATH);
  revalidatePath(WHATSAPP_DRAFTS_PATH);
  redirect(withQuery(origin ?? "/chamados/rascunhos", "ok=movido"));
}

/** Devolve o rascunho excluído para a lista de rascunhos do autor. */

export async function restoreTicketDraftAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const draftId = Number(formData.get("draft_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (!draft || (!isAdmin && draft.createdBy !== user.id)) {
    redirect("/chamados/excluidos/rascunhos");
  }
  logActivity({
    kind: "chamado",
    action: "Rascunho restaurado",
    summary: `Rascunho de chamado restaurado: ${draft.payload.subject}`,
    detail: `Devolvido à lista de rascunhos por ${user.name}.`,
    actorId: user.id,
    actorName: user.name,
    userId: draft.requesterId,
    userName: draft.payload.requesterName,
    priority: draft.payload.priority,
  });
  restoreTicketDraft(draft.id);
  revalidatePath("/chamados/rascunhos");
  revalidatePath("/chamados/excluidos");
  redirect("/chamados/excluidos/rascunhos?ok=restaurado");
}

/** Apaga o rascunho da lixeira e os arquivos enviados, em definitivo. */

export async function purgeTicketDraftAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const draftId = Number(formData.get("draft_id") ?? 0);
  const draft = getTicketDraft(draftId);
  if (!draft || (!isAdmin && draft.createdBy !== user.id)) {
    redirect("/chamados/excluidos/rascunhos");
  }
  logActivity({
    kind: "chamado",
    action: "Rascunho excluído em definitivo",
    summary: `Rascunho de chamado excluído em definitivo: ${draft.payload.subject}`,
    detail: `Anexos apagados: ${draft.attachments.length} · o chamado não chegou a ser aberto.`,
    actorId: user.id,
    actorName: user.name,
    userId: draft.requesterId,
    userName: draft.payload.requesterName,
    priority: draft.payload.priority,
  });
  deleteTicketDraft(draft.id, { removeFiles: true });
  revalidatePath("/chamados/excluidos/rascunhos");
  revalidatePath("/chamados/excluidos");
  redirect("/chamados/excluidos/rascunhos?ok=excluido");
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
  const requestedBranch = formData.get("branch_id");
  const branchId =
    requestedBranch === null ? (ticket.branch_id ?? null) : Number(requestedBranch) || null;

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

  // A filial pode ser trocada pelo solicitante. Se o chamado ainda não tem
  // responsável e a nova filial tem técnico, ele passa a ser o responsável.
  if (branchId !== (ticket.branch_id ?? null)) {
    const branch = branchId ? branchWithTechnician(branchId) : undefined;
    sets.push("branch_id = ?");
    params.push(branch ? branch.id : null);
    details.push(`Filial: ${branch?.name ?? "não informada"}`);
    if (branch?.technician_id && !ticket.assignee_id) {
      sets.push("assignee_id = ?");
      params.push(branch.technician_id);
      if (ticket.status === "aberto") {
        sets.push("status = ?");
        params.push("em_andamento");
      }
      details.push(`Responsável: ${branch.technician_name}`);
    }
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
  if (!canAccessBranch(user, ticket.branch_id)) redirect("/chamados");

  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO ticket_messages (ticket_id, author_id, body, internal, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(ticketId, user.id, body, internal, now);

  const updates: string[] = ["updated_at = ?"];
  const params: Array<string | number | null> = [now];

  if (staff && !internal && !ticket.first_response_at) {
    updates.push("first_response_at = ?");
    params.push(now);
  }

  // Resposta da equipe ao solicitante: o chamado fica "Aguardando solicitante" e
  // guarda o status anterior. Quando o solicitante responde, ele volta ao que era.
  let statusFrom: TicketStatus | null = null;
  let statusTo: TicketStatus | null = null;
  if (staff && !internal) {
    if (ticket.status === "aguardando") {
      // Já aguardava: preserva o status de retorno e garante um destino conhecido.
      if (!ticket.status_before_waiting) {
        updates.push("status_before_waiting = ?");
        params.push("em_andamento");
      }
    } else if (OPEN_STATUSES.includes(ticket.status)) {
      updates.push("status = ?", "status_before_waiting = ?");
      params.push("aguardando", ticket.status);
      statusFrom = ticket.status;
      statusTo = "aguardando";
    }
  } else if (!staff && ticket.status === "aguardando") {
    const stored = ticket.status_before_waiting;
    const restore: TicketStatus =
      stored && stored !== "aguardando" && OPEN_STATUSES.includes(stored)
        ? stored
        : "em_andamento";
    updates.push("status = ?", "status_before_waiting = NULL");
    params.push(restore);
    statusFrom = "aguardando";
    statusTo = restore;
  }

  db.prepare(`UPDATE tickets SET ${updates.join(", ")} WHERE id = ?`).run(...params, ticketId);

  if (statusFrom && statusTo) {
    db.prepare(
      "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'alteracao', ?, ?)",
    ).run(
      ticketId,
      user.id,
      `Status: ${STATUS_LABELS[statusFrom]} → ${STATUS_LABELS[statusTo]}`,
      now,
    );
  }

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
  if (!canAccessBranch(user, ticket.branch_id)) redirect("/chamados");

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
  const requestedBranch = formData.get("branch_id");
  const branchId =
    requestedBranch === null ? (ticket.branch_id ?? null) : Number(requestedBranch) || null;
  // O técnico não move o chamado para uma filial fora da responsabilidade dele.
  if (branchId !== null && !canAccessBranch(user, branchId)) {
    redirect(`/chamados/${ticketId}?erro=permissao`);
  }

  const now = new Date().toISOString();
  const details: string[] = [];
  const sets: string[] = ["updated_at = ?"];
  const params: Array<string | number | null> = [now];

  if (status !== ticket.status) {
    sets.push("status = ?");
    params.push(status);
    details.push(`Status: ${STATUS_LABELS[ticket.status]} → ${STATUS_LABELS[status]}`);

    // Ao entrar em "Aguardando solicitante", lembra o status de retorno; ao sair, descarta.
    if (status === "aguardando" && OPEN_STATUSES.includes(ticket.status)) {
      sets.push("status_before_waiting = ?");
      params.push(ticket.status);
    } else {
      sets.push("status_before_waiting = NULL");
    }

    if (status === "resolvido") {
      sets.push("resolved_at = ?");
      params.push(now);
      sets.push("closed_at = NULL");
    } else if (status === "excluido" || status === "cancelado") {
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

  // Técnico ou administrador também podem corrigir a filial do chamado.
  if (branchId !== (ticket.branch_id ?? null)) {
    const branch = branchId ? branchWithTechnician(branchId) : undefined;
    sets.push("branch_id = ?");
    params.push(branch ? branch.id : null);
    details.push(`Filial: ${branch?.name ?? "não informada"}`);
    if (branch?.technician_id && !ticket.assignee_id && !isAdmin) {
      sets.push("assignee_id = ?");
      params.push(branch.technician_id);
      if (ticket.status === "aberto") {
        sets.push("status = ?");
        params.push("em_andamento");
      }
      details.push(`Responsável: ${branch.technician_name}`);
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

  // Somente o administrador troca o solicitante do chamado.
  const requestedRequester = formData.get("requester_id");
  if (isAdmin && requestedRequester !== null && Number(requestedRequester)) {
    const requesterId = Number(requestedRequester);
    if (requesterId !== (ticket.requester_id ?? null)) {
      const target = db
        .prepare("SELECT name, active FROM users WHERE id = ?")
        .get(requesterId) as { name: string; active: number } | undefined;
      if (!target || target.active !== 1) {
        redirect(`/chamados/${ticketId}?erro=solicitante`);
      }
      sets.push("requester_id = ?");
      params.push(requesterId);
      details.push(
        `Solicitante: ${ticket.requester_name ?? "não informado"} → ${target.name}`,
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

/** Encerramento rápido: resolvido, excluído ou cancelado, sempre com revisão no modal. */

export async function finalizeTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const status = String(formData.get("status") ?? "");
  // O solicitante só cancela o próprio chamado; resolver/excluir continua com a equipe.
  if (user.role === "solicitante" && status !== "cancelado") redirect("/chamados");
  const ticketId = Number(formData.get("ticket_id") ?? 0);
  const ticket = getTicket(ticketId);
  if (!ticket) redirect("/chamados");
  if (user.role === "solicitante") {
    if (ticket.requester_id !== user.id) redirect("/chamados");
  } else {
    if (!canAccessBranch(user, ticket.branch_id)) redirect("/chamados");
    if (user.role === "agente" && ticket.assignee_id !== user.id) {
      redirect(`/chamados/${ticketId}?erro=assumir`);
    }
  }

  if (!["resolvido", "excluido", "cancelado"].includes(status)) {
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
  if (!canAccessBranch(user, ticket.branch_id)) redirect("/chamados");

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
