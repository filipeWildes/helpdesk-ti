"use server";

/**
 * Ações do módulo E-mail (Microsoft 365 / Microsoft Graph).
 *
 * Camada Controller — ver ARQUITETURA.md. Todas as ações são exclusivas do
 * administrador: o módulo ainda não é aberto para técnicos e solicitantes.
 * Toda alteração (credenciais, modelo, destinatários, rascunhos, envio e caixas)
 * fica registrada no log geral.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "../activity";
import { isPrimaryAdmin, requireAdmin } from "../auth";
import { setMicrosoftConfigListed, setSetting } from "../settings";
import {
  addEmailMessageAttachments,
  addEmailTypeRecipient,
  attachmentFile,
  composeEmailBody,
  createEmailMessage,
  createEmailType,
  deleteEmailType,
  emailMessageAreaLabel,
  emailTypeSlug,
  senderForUser,
  deleteEmailMessage,
  emailCredentials,
  emailNeedLabel,
  EMAIL_SENDER_SETTING,
  getEmailMessage,
  getEmailRecipient,
  getEmailTypeById,
  getEmailTypeBySlug,
  getSupplyArea,
  listEmailMessageAttachments,
  listSuppliesByIds,
  listEmailTypeRecipients,
  markEmailSent,
  normalizeNeedBy,
  outlookEmailHtml,
  purgeEmailMessage,
  recipientKind,
  removeEmailMessageAttachment,
  removeEmailTypeRecipient,
  restoreEmailMessage,
  sanitizeEmailHtml,
  saveEmailCredentials,
  recordEmailSendFailure,
  setEmailError,
  updateEmailMessage,
  updateEmailTypeRecipient,
  updateEmailTypeTemplate,
  isValidEmailAddress,
  type EmailAttachmentRow,
  type EmailDraftItem,
  type EmailMessageRecipient,
} from "../email";
import { attachmentsContext } from "../email-attachments";
import { uploadPublicPath } from "../types";
import {
  checkGraphCredentials,
  resetGraphCheck,
  sendEmailViaGraph,
} from "../email-graph";
import {
  AI_SETTINGS_PATH,
  EMAIL_FAILED_PATH,
  EMAIL_PATH,
  EMAIL_SENT_PATH,
  EMAIL_SETTINGS_PATH,
} from "../routes";
import { removeUpload, saveAttachments } from "../uploads";

const EMAIL_DRAFTS_PATH = `${EMAIL_PATH}/rascunhos`;
const EMAIL_DELETED_PATH = `${EMAIL_PATH}/excluidos`;

function revalidateEmail(): void {
  revalidatePath(EMAIL_PATH);
  revalidatePath(EMAIL_DRAFTS_PATH);
  revalidatePath(EMAIL_SENT_PATH);
  revalidatePath(EMAIL_DELETED_PATH);
  revalidatePath(EMAIL_FAILED_PATH);
  revalidatePath(EMAIL_SETTINGS_PATH);
}

/** Onde a ação foi disparada: "modal" volta para a lista com a prévia aberta. */
function returnTarget(formData: FormData, messageId: number, ok: string, erro = ""): string {
  const origem = String(formData.get("origem") ?? "");
  const query = erro ? `erro=${erro}` : `ok=${ok}`;
  if (origem === "modal") return `${EMAIL_DRAFTS_PATH}?ver=${messageId}&${query}`;
  return `${EMAIL_PATH}/previa/${messageId}?${query}`;
}

async function readNewAttachments(formData: FormData) {
  const files = formData
    .getAll("attachments")
    .filter((value): value is File => typeof value !== "string" && value.size > 0);
  if (!files.length) return [];
  return saveAttachments(files);
}

/** Lista de destinatários a partir das caixas marcadas (Para e Cc). */
function readKeptRecipients(
  formData: FormData,
  message: NonNullable<ReturnType<typeof getEmailMessage>>,
  kind: "to" | "cc",
): EmailMessageRecipient[] {
  const keep = new Set(
    formData.getAll(kind === "to" ? "keep_to" : "keep_cc").map((value) => String(value).toLowerCase()),
  );
  return message.recipients
    .filter((recipient) => recipientKind(recipient.kind) === kind)
    .filter((recipient) => keep.has(recipient.address.toLowerCase()))
    .map((recipient) => ({ address: recipient.address, name: recipient.name, kind }));
}

function appendAddresses(
  list: EmailMessageRecipient[],
  raw: string,
  name: string,
  kind: "to" | "cc",
): { invalid: string[] } {
  const invalid: string[] = [];
  for (const part of raw.split(/[,;\s]+/).filter(Boolean)) {
    if (!isValidEmailAddress(part)) {
      invalid.push(part);
      continue;
    }
    const address = part.toLowerCase();
    if (list.some((recipient) => recipient.address.toLowerCase() === address)) continue;
    list.push({ address, name: name.trim(), kind });
  }
  return { invalid };
}

function attachmentPublicPath(attachment: EmailAttachmentRow): string {
  return uploadPublicPath(attachment.stored_name);
}

/* ------------------------------------------------------------------ *
 * Configurações
 * ------------------------------------------------------------------ */

/** Salva as credenciais do aplicativo no Entra ID. */
export async function saveEmailCredentialsAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const tenantId = String(formData.get("tenant_id") ?? "").trim();
  const clientId = String(formData.get("client_id") ?? "").trim();
  const clientSecret = String(formData.get("client_secret") ?? "").trim();

  saveEmailCredentials({ tenantId, clientId, clientSecret });
  // As credenciais mudaram: a próxima abertura da tela autentica de novo.
  resetGraphCheck();
  // Salvar pela lista de configurações de API também inclui a configuração nela.
  setMicrosoftConfigListed(true);
  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: "Configuração de e-mail atualizada",
    detail: `ID do diretório ${tenantId || "(vazio)"} e ID do aplicativo ${
      clientId || "(vazio)"
    } ajustados por ${admin.name}.${
      clientSecret ? " O segredo do cliente foi substituído." : " O segredo salvo foi mantido."
    } O valor do segredo não é registrado no log.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  revalidatePath(AI_SETTINGS_PATH);
  redirect(`${AI_SETTINGS_PATH}?ok=credenciais`);
}

/**
 * Salva o e-mail remetente de reserva em Configurações de e-mail. Fica habilitado
 * só quando as credenciais do Microsoft Graph estão cadastradas e autenticando no
 * login da Microsoft; sem isso nada é alterado.
 */
export async function saveEmailSenderAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (!isPrimaryAdmin(admin)) {
    redirect(`${EMAIL_SETTINGS_PATH}?erro=remetente-permissao`);
  }

  const sender = String(formData.get("sender") ?? "").trim();
  if (!isValidEmailAddress(sender)) {
    redirect(`${EMAIL_SETTINGS_PATH}?erro=remetente`);
  }

  const graph = await checkGraphCredentials();
  if (!graph.ok) redirect(`${EMAIL_SETTINGS_PATH}?erro=remetente-graph`);

  setSetting(EMAIL_SENDER_SETTING, sender);
  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: "E-mail remetente de reserva alterado",
    detail: `Remetente ${sender} ajustado por ${admin.name}, com as credenciais do Microsoft Graph autenticando.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  revalidatePath(EMAIL_SETTINGS_PATH);
  redirect(`${EMAIL_SETTINGS_PATH}?ok=remetente`);
}

/** Cadastra um modelo de e-mail novo, com assunto, corpo e destinatários próprios. */
export async function createEmailTypeAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const label = String(formData.get("label") ?? "").trim();
  const slugInput = String(formData.get("slug") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const subject = String(formData.get("subject_template") ?? "").trim();
  const body = sanitizeEmailHtml(String(formData.get("body_template") ?? "")).trim();

  const created = createEmailType({
    label,
    slug: slugInput || emailTypeSlug(label),
    description,
    subject,
    body,
  });

  if (created.error || !created.id) {
    redirect(`${EMAIL_SETTINGS_PATH}?erro=modelo-${created.error ?? "novo"}`);
  }

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Modelo de e-mail cadastrado: ${label}`,
    detail: `Tipo #${created.id} (${label}) criado com assunto e corpo próprios por ${admin.name}. Os destinatários e as cópias são cadastrados dentro do próprio modelo.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(`${EMAIL_SETTINGS_PATH}?ok=modelo-criado`);
}

/** Exclui um modelo de e-mail que ainda não foi usado por nenhuma mensagem. */
export async function deleteEmailTypeAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const typeId = Number(formData.get("type_id") ?? 0);
  const type = getEmailTypeById(typeId);
  const error = deleteEmailType(typeId);

  revalidateEmail();
  if (error) redirect(`${EMAIL_SETTINGS_PATH}?erro=modelo-${error}`);

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Modelo de e-mail excluído: ${type?.label ?? `#${typeId}`}`,
    detail: `O tipo #${typeId} (${type?.label ?? "sem nome"}), com os destinatários e as cópias dele, foi excluído por ${admin.name}. E-mails já gerados continuam no histórico.`,
    actorId: admin.id,
    actorName: admin.name,
  });
  redirect(`${EMAIL_SETTINGS_PATH}?ok=modelo-excluido`);
}

/** Salva o modelo de assunto e corpo de um tipo de e-mail. */
export async function saveEmailTemplateAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const typeId = Number(formData.get("type_id") ?? 0);
  const subject = String(formData.get("subject_template") ?? "").trim();
  const body = sanitizeEmailHtml(String(formData.get("body_template") ?? "")).trim();
  const type = getEmailTypeById(typeId);

  if (!type || !subject || body.replace(/<[^>]+>/g, " ").trim().length < 10) {
    redirect(`${EMAIL_SETTINGS_PATH}?erro=modelo`);
  }

  updateEmailTypeTemplate(typeId, subject, body);
  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Modelo de e-mail atualizado: ${type.label}`,
    detail: `Assunto e corpo do tipo #${typeId} (${type.label}) atualizados por ${admin.name}. O modelo é preservado no banco com a formatação, imagens e tabelas.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(`${EMAIL_SETTINGS_PATH}?ok=modelo`);
}

/** Cadastra um destinatário (Para ou Cc) no tipo de e-mail. */
export async function addEmailRecipientAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const typeId = Number(formData.get("type_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const kind = recipientKind(String(formData.get("kind") ?? "to"));
  const error = addEmailTypeRecipient(typeId, address, name, kind);

  revalidateEmail();
  if (error) redirect(`${EMAIL_SETTINGS_PATH}?erro=destinatario-${error}`);

  const type = getEmailTypeById(typeId);
  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Destinatário${kind === "cc" ? " em cópia" : ""} adicionado: ${address}`,
    detail: `${address}${name ? ` (${name})` : ""} entra na lista do tipo ${
      type?.label ?? `#${typeId}`
    } como ${kind === "cc" ? "Cc" : "Para"}, por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });
  redirect(`${EMAIL_SETTINGS_PATH}?ok=destinatario`);
}

/** Edita nome, endereço e o tipo (Para/Cc) de um destinatário já cadastrado. */
export async function updateEmailRecipientAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const kind = recipientKind(String(formData.get("kind") ?? "to"));
  const current = getEmailRecipient(id);
  const error = updateEmailTypeRecipient(id, address, name, kind);

  revalidateEmail();
  if (error) redirect(`${EMAIL_SETTINGS_PATH}?erro=destinatario-${error}`);

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Destinatário atualizado: ${address.toLowerCase()}`,
    detail: `Antes: ${current?.address ?? "—"} (${current?.kind === "cc" ? "Cc" : "Para"}). Depois: ${address.toLowerCase()} (${kind === "cc" ? "Cc" : "Para"}), por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });
  redirect(`${EMAIL_SETTINGS_PATH}?ok=destinatario-atualizado`);
}

/** Remove um destinatário da configuração do tipo de e-mail. */
export async function deleteEmailRecipientAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const current = getEmailRecipient(id);
  removeEmailTypeRecipient(id);

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Destinatário removido: ${current?.address ?? `#${id}`}`,
    detail: `${current?.address ?? `#${id}`} saiu da lista do tipo ${current?.type_label ?? "de e-mail"} por ${admin.name}. E-mails já gerados não mudam.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(`${EMAIL_SETTINGS_PATH}?ok=destinatario-removido`);
}

/* ------------------------------------------------------------------ *
 * Novo e-mail → prévia
 * ------------------------------------------------------------------ */

/** Página de origem do formulário (o modal envia o caminho): sempre dentro do sistema. */
function formReturnPath(formData: FormData, fallback: string): string {
  const raw = String(formData.get("return_path") ?? "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw.split("?")[0];
}

/**
 * Monta a requisição escolhida, extrai o texto dos anexos, gera o corpo pelo
 * modelo + IA e guarda como rascunho. Os itens podem vir de categorias e áreas
 * diferentes na mesma requisição; a lista de rascunhos abre com a prévia em
 * modal, então nada é enviado antes da confirmação.
 */
export async function previewEmailAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const back = formReturnPath(formData, `${EMAIL_PATH}/novo`);
  const slug = String(formData.get("tipo") ?? "").trim();
  const type = getEmailTypeBySlug(slug);

  if (!type) redirect(`${back}?erro=tipo`);

  const ids = formData
    .getAll("insumo")
    .map((value) => Number(value))
    .filter((value): value is number => Number.isInteger(value) && value > 0);
  const supplies = listSuppliesByIds(ids);
  const items: EmailDraftItem[] = [];
  for (const supply of supplies) {
    const quantity = Math.floor(Number(formData.get(`qtd_${supply.id}`) ?? 0));
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 9999) continue;
    items.push({
      supplyId: supply.id,
      supplyName: supply.name,
      unit: supply.unit,
      quantity,
      stock: supply.stock,
    });
  }

  if (!items.length) {
    redirect(`${back}?erro=itens`);
  }

  // A mensagem guarda a área quando todos os itens são da mesma categoria; o
  // rótulo enviado ao modelo e à IA lista todas as áreas usadas.
  const areaSlugs = [...new Set(supplies.map((supply) => supply.area))];
  const areaLabels = [...new Set(areaSlugs.map((area) => getSupplyArea(area)?.label ?? area))];
  const areaLabel = areaLabels.join(" e ") || "Insumos";
  const messageArea = areaSlugs.length === 1 ? areaSlugs[0] : null;

  const neededBy = normalizeNeedBy(String(formData.get("needed_by") ?? "")) || "disponibilidade";
  const neededDate = String(formData.get("needed_date") ?? "").trim();
  const attachments = await readNewAttachments(formData);
  const recipients = listEmailTypeRecipients(type.id).map((recipient) => ({
    address: recipient.address,
    name: recipient.name,
    kind: recipientKind(recipient.kind),
  }));
  // O administrador primário envia pelo remetente configurado; os demais, pelo
  // e-mail do próprio cadastro.
  const sender = senderForUser(admin);
  // Conta sem e-mail no cadastro não envia: o remetente configurado não é reserva.
  if (!sender) redirect(`${EMAIL_DRAFTS_PATH}?erro=sem-remetente`);
  const content = await composeEmailBody({
    type,
    areaLabel,
    items,
    adminName: admin.name,
    sectorName: admin.sector_name ?? "",
    branchName: admin.branch_name ?? "",
    branchId: admin.branch_id,
    sender,
    neededBy,
    neededDate,
    attachments,
    attachmentContext: attachments.length ? attachmentsContext(attachments) : "",
  });

  const messageId = createEmailMessage({
    typeId: type.id,
    subject: content.subject,
    bodyHtml: content.html,
    sender,
    area: messageArea,
    neededBy,
    neededDate,
    createdBy: admin.id,
    aiSource: content.source,
    recipients,
    items,
    attachments,
  });

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Prévia de e-mail gerada: ${content.subject}`,
    detail: `${items.length} item(ns) de ${areaLabel} · ${emailNeedLabel(neededBy, neededDate)} · ${
      attachments.length ? `${attachments.length} anexo(s)` : "sem anexos"
    } · ${content.note} · por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(
    `${EMAIL_DRAFTS_PATH}?ver=${messageId}${
      recipients.length ? "" : "&erro=destinatarios"
    }&ok=gerado`,
  );
}

/** Refaz o corpo da prévia com o modelo atual, os anexos e a IA cadastrada. */
export async function regenerateEmailAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const message = getEmailMessage(id);
  if (!message) redirect(`${EMAIL_DRAFTS_PATH}?erro=nao-encontrado`);

  const type = getEmailTypeById(message.email_type_id);
  if (!type) redirect(`${EMAIL_PATH}/previa/${id}?erro=modelo`);
  // A mensagem pode ter itens de mais de uma categoria de insumo.
  const areaLabel =
    (message.area ? getSupplyArea(message.area)?.label : "") ||
    emailMessageAreaLabel(id) ||
    "Insumos";

  // Anexos novos entram antes da geração, para a IA já considerar o conteúdo deles.
  const newFiles = await readNewAttachments(formData);
  if (newFiles.length) addEmailMessageAttachments(id, newFiles);
  const attachments = [...message.attachments.map(attachmentFile), ...newFiles];

  const sender = senderForUser(admin);
  if (!sender) redirect(`${EMAIL_PATH}/previa/${id}?erro=sem-remetente`);
  const content = await composeEmailBody({
    type,
    areaLabel,
    items: message.items.map((item) => ({
      supplyId: item.supply_id,
      supplyName: item.supply_name,
      unit: item.unit,
      quantity: item.quantity,
      stock: item.stock,
    })),
    adminName: admin.name,
    sectorName: admin.sector_name ?? "",
    branchName: admin.branch_name ?? "",
    branchId: admin.branch_id,
    sender,
    neededBy: message.needed_by,
    neededDate: message.needed_date,
    attachments,
    attachmentContext: attachments.length ? attachmentsContext(attachments) : "",
  });

  // Atualiza também os destinatários configurados no tipo, preservando os que
  // foram adicionados manualmente na prévia.
  const recipients = [...message.recipients];
  for (const recipient of listEmailTypeRecipients(type.id)) {
    const address = recipient.address.toLowerCase();
    if (recipients.some((item) => item.address.toLowerCase() === address)) continue;
    recipients.push({
      address: recipient.address,
      name: recipient.name,
      kind: recipientKind(recipient.kind),
    });
  }

  updateEmailMessage(id, {
    subject: content.subject,
    bodyHtml: content.html,
    recipients,
    aiSource: content.source,
    sender,
    error: "",
  });

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Prévia de e-mail refeita: ${content.subject}`,
    detail: `${content.note}${newFiles.length ? ` · ${newFiles.length} anexo(s) adicionado(s)` : ""} · por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(returnTarget(formData, id, "gerado"));
}

/** Salva as alterações feitas na prévia: assunto, corpo, prazo, destinatários e anexos. */
export async function updateEmailDraftAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const message = getEmailMessage(id);
  if (!message) redirect(`${EMAIL_DRAFTS_PATH}?erro=nao-encontrado`);

  const subject = String(formData.get("subject") ?? "").trim();
  const bodyHtml = sanitizeEmailHtml(String(formData.get("body_html") ?? ""));
  if (subject.length < 3 || bodyHtml.replace(/<[^>]+>/g, " ").trim().length < 10) {
    redirect(returnTarget(formData, id, "", "conteudo"));
  }

  const neededBy = normalizeNeedBy(String(formData.get("needed_by") ?? ""));
  const neededDate = String(formData.get("needed_date") ?? "").trim();
  if (neededBy === "data" && !/^\d{4}-\d{2}-\d{2}$/.test(neededDate)) {
    redirect(returnTarget(formData, id, "", "prazo"));
  }

  const recipients = [
    ...readKeptRecipients(formData, message, "to"),
    ...readKeptRecipients(formData, message, "cc"),
  ];
  const extraTo = appendAddresses(
    recipients,
    String(formData.get("extra_to") ?? ""),
    String(formData.get("extra_to_name") ?? ""),
    "to",
  );
  const extraCc = appendAddresses(
    recipients,
    String(formData.get("extra_cc") ?? ""),
    String(formData.get("extra_cc_name") ?? ""),
    "cc",
  );

  if (extraTo.invalid.length || extraCc.invalid.length) {
    redirect(returnTarget(formData, id, "", "destinatario"));
  }
  if (!recipients.some((recipient) => recipient.kind === "to")) {
    redirect(returnTarget(formData, id, "", "sem-destinatario"));
  }

  // Anexos removidos na edição saem do banco e do disco.
  const removed = new Set(formData.getAll("remove_attachment").map((value) => Number(value)));
  const removedFiles = message.attachments.filter((file) => removed.has(file.id));
  for (const file of removedFiles) {
    removeEmailMessageAttachment(file.id);
    removeUpload(attachmentPublicPath(file));
  }

  const newFiles = await readNewAttachments(formData);
  if (newFiles.length) addEmailMessageAttachments(id, newFiles);

  updateEmailMessage(id, { subject, bodyHtml, recipients, neededBy, neededDate, error: "" });

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `Prévia de e-mail editada: ${subject}`,
    detail: `Assunto, corpo, prazo (${emailNeedLabel(neededBy, neededDate)}) e destinatários ajustados por ${admin.name}. Anexos: ${
      newFiles.length ? `${newFiles.length} adicionado(s)` : "nenhum novo"
    }${removedFiles.length ? `, ${removedFiles.length} removido(s)` : ""}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(returnTarget(formData, id, "salvo"));
}

/** Mantém a prévia na caixa de rascunhos (ela já está salva no banco). */
export async function saveEmailDraftAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const message = getEmailMessage(id);

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `E-mail mantido em rascunhos: ${message?.subject ?? `#${id}`}`,
    detail: `A prévia continua na caixa de rascunhos, sem envio, por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(`${EMAIL_DRAFTS_PATH}?ok=rascunho${id ? `&id=${id}` : ""}`);
}

/* ------------------------------------------------------------------ *
 * Envio e caixas
 * ------------------------------------------------------------------ */

/** Envia a prévia pelo Microsoft Graph e move a mensagem para Enviados. */
export async function sendEmailAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const message = getEmailMessage(id);
  if (!message) redirect(`${EMAIL_DRAFTS_PATH}?erro=nao-encontrado`);
  if (message.status === "enviado") redirect(`${EMAIL_SENT_PATH}?erro=ja-enviado`);

  const to = message.recipients.filter((recipient) => recipient.kind !== "cc");
  const cc = message.recipients.filter((recipient) => recipient.kind === "cc");
  // O remetente é resolvido agora pelo papel de quem envia: o valor guardado na
  // prévia pode ter sido gerado por outro administrador.
  const sender = senderForUser(admin);
  if (!sender) redirect(`${EMAIL_PATH}/previa/${message.id}?erro=sem-remetente`);

  const result = await sendEmailViaGraph({
    subject: message.subject,
    // O Word (Outlook) ignora <thead>/<th> e a grade só em CSS: sem o ajuste, o
    // destinatário recebe a lista de itens fora da tabela, diferente da prévia.
    html: outlookEmailHtml(message.body_html),
    sender,
    recipients: to,
    cc,
    attachments: message.attachments.map((file) => ({
      file_name: file.file_name,
      stored_name: file.stored_name,
      mime_type: file.mime_type,
      size: file.size,
    })),
  });

  if (!result.ok) {
    recordEmailSendFailure(id, result.error);
    logActivity({
      kind: "sistema",
      action: "E-mail",
      summary: `Falha no envio de e-mail: ${message.subject}`,
      detail: `${result.error} A prévia continua nos rascunhos. Tentativa de ${admin.name}.`,
      actorId: admin.id,
      actorName: admin.name,
    });
    revalidateEmail();
    // A fila de falhas tenta de novo no lugar: o usuário volta para a mesma lista.
    if (String(formData.get("origem") ?? "") === "falhas") {
      redirect(`${EMAIL_FAILED_PATH}?erro=envio&id=${id}`);
    }
    redirect(returnTarget(formData, id, "", "envio"));
  }

  // A prévia passa a mostrar o endereço que realmente enviou (o remetente pode ter
  // sido resolvido agora, diferente do que foi gravado na geração).
  const sentFrom = result.sender || sender;
  if (sentFrom !== message.sender) updateEmailMessage(id, { sender: sentFrom });

  markEmailSent(id);
  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `E-mail enviado: ${message.subject}`,
    detail: `${to.length} destinatário(s) e ${cc.length} em cópia · ${
      message.attachments.length
    } anexo(s) · prazo ${emailNeedLabel(message.needed_by, message.needed_date)} · remetente ${sentFrom} · por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(`${EMAIL_SENT_PATH}?ok=enviado`);
}

/**
 * Reenvia um rascunho da fila de falhas. Usa o mesmo envio da prévia: o remetente é
 * resolvido agora, e a mensagem só sai da fila quando o Graph aceita.
 */
export async function retryFailedEmailAction(formData: FormData): Promise<void> {
  const retry = new FormData();
  retry.set("id", String(formData.get("id") ?? ""));
  retry.set("origem", "falhas");
  await sendEmailAction(retry);
}

/** Move a mensagem para a caixa de excluídos. */
export async function deleteEmailMessageAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const origin = String(formData.get("origem") ?? "rascunho");
  const message = getEmailMessage(id);
  deleteEmailMessage(id);

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `E-mail movido para excluídos: ${message?.subject ?? `#${id}`}`,
    detail: `${message ? `${message.items_count} item(ns), ${message.recipients_count} destinatário(s) e ${message.attachments_count} anexo(s)` : "Mensagem"} preservados no banco; pode ser restaurado por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  const back =
    origin === "enviado" ? `${EMAIL_SENT_PATH}?ok=excluido` : `${EMAIL_DRAFTS_PATH}?ok=excluido`;
  redirect(back);
}

/** Devolve a mensagem à caixa de origem (rascunhos ou enviados). */
export async function restoreEmailMessageAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const message = getEmailMessage(id);
  restoreEmailMessage(id);

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `E-mail restaurado: ${message?.subject ?? `#${id}`}`,
    detail: `A mensagem voltou para ${
      message?.sent_at ? "Enviados" : "Rascunhos"
    } por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(`${EMAIL_DELETED_PATH}?ok=restaurado`);
}

/** Exclui definitivamente a mensagem, os destinatários, os itens e os anexos. */
export async function purgeEmailMessageAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = Number(formData.get("id") ?? 0);
  const message = getEmailMessage(id);
  const attachments = listEmailMessageAttachments(id);

  purgeEmailMessage(id);
  for (const attachment of attachments) removeUpload(attachmentPublicPath(attachment));

  logActivity({
    kind: "sistema",
    action: "E-mail",
    summary: `E-mail excluído definitivamente: ${message?.subject ?? `#${id}`}`,
    detail: `Mensagem, destinatários, itens e ${attachments.length} anexo(s) apagados por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateEmail();
  redirect(`${EMAIL_DELETED_PATH}?ok=excluido`);
}
