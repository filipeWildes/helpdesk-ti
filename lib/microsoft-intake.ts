/**
 * Entrada de chamados pelo Microsoft 365.
 *
 * Lê os e-mails da caixa de entrada e os chats 1:1 do Teams da conta Microsoft
 * vinculada por cada usuário e registra cada mensagem em
 * `microsoft_intake_items`. Nada é aberto automaticamente: quando o
 * administrador ou o técnico clica em “Gerar chamado”, a IA lê a mensagem e o
 * histórico dela, guarda a análise e o modal do chamado abre preenchido para
 * conferência.
 *
 * A mesma mensagem nunca entra duas vezes na lista: `microsoft_intake_items`
 * guarda a origem e o id da mensagem.
 */

import { after } from "next/server";
import { getDb } from "./db";
import {
  listMicrosoftAutoSyncUsers,
  listMicrosoftChats,
  microsoftChatThreadText,
  microsoftEmailThreadText,
  listMicrosoftEmails,
  listMicrosoftSentEmails,
  microsoftAccessToken,
  microsoftConnection,
} from "./microsoft";
import { listEquipmentByUser } from "./queries";
import {
  whatsappChannelSlug,
  whatsappMessageHistory,
  whatsappUserByPhone,
} from "./whatsapp";
import { createTicketDraft, deleteUserDrafts, type TicketDraftPayload } from "./ticket-drafts";
import {
  emailOutgoingInstructions,
  getSetting,
  isMicrosoftAutoSyncEnabled,
  microsoftAnalysisMinutes,
  microsoftIntakeInstructions,
  setSetting,
  teamsAnalysisMinutes,
  teamsIntakeInstructions,
  whatsappIntakeInstructions,
} from "./settings";
import { classifyTicketText, type TicketIntake } from "./ticket-intake";

/** Janela de leitura da primeira verificação (sem uma anterior). */
const FIRST_SYNC_HOURS = 48;
/** Última passagem da verificação automática: e-mail e Teams têm tempos próprios. */
const AUTO_SYNC_EMAIL_SETTING = "microsoft_last_sync_at";
const AUTO_SYNC_TEAMS_SETTING = "microsoft_last_sync_teams_at";
/** Canais com leitura só manual: a caixa de saída e o WhatsApp. */
const LAST_SYNC_EMAIL_OUT_SETTING = "microsoft_last_sync_email_out_at";
const LAST_SYNC_WHATSAPP_SETTING = "whatsapp_last_sync_at";

/** Marca a passagem de um canal (ou de todos, em "ambos"). */
function markSync(source: IntakeSource, at: string): void {
  if (source === "email-out" || source === "whatsapp") {
    setSetting(
      source === "whatsapp" ? LAST_SYNC_WHATSAPP_SETTING : LAST_SYNC_EMAIL_OUT_SETTING,
      at,
    );
    return;
  }
  if (source !== "teams") setSetting(AUTO_SYNC_EMAIL_SETTING, at);
  if (source !== "email") setSetting(AUTO_SYNC_TEAMS_SETTING, at);
}

/** Leitura pedida na tela: as caixas de entrada de e-mail e Teams, a caixa de saída e o WhatsApp. */
export type IntakeSource = "email" | "email-out" | "teams" | "whatsapp" | "ambos";

/** Origem guardada em cada entrada. */
export type IntakeKind = "email" | "email-out" | "teams" | "whatsapp";

export interface IntakeSyncResult {
  ok: boolean;
  /** Entradas novas registradas na verificação. */
  created: number;
  error: string;
}

/** Remetente encontrado no cadastro (ativo ou não). */
interface IntakeSender {
  id: number;
  name: string;
  login: string;
  sector_name: string;
  branch_id: number | null;
}

interface IncomingItem {
  source: IntakeKind;
  externalId: string;
  senderEmail: string;
  subject: string;
  body: string;
  receivedAt: string;
}

function sourceLabel(source: IntakeKind): string {
  if (source === "teams") return "Teams";
  if (source === "whatsapp") return "WhatsApp";
  if (source === "email-out") return "e-mail enviado";
  return "e-mail";
}

/** Desde quando olhar: a última verificação (menos 1 h) ou as últimas 48 h. */
function sinceIso(lastSyncAt: string | null): string {
  const previous = lastSyncAt ? new Date(lastSyncAt).getTime() : 0;
  const from = previous
    ? previous - 60 * 60 * 1000
    : Date.now() - FIRST_SYNC_HOURS * 60 * 60 * 1000;
  return new Date(from).toISOString();
}

/**
 * Usuário do cadastro com o e-mail do remetente. O cadastro inativo também
 * serve: o chamado é da pessoa que escreveu, e quem decide abri-lo é o
 * administrador ou o técnico, no clique em “Gerar chamado”.
 */
function findSender(email: string): IntakeSender | undefined {
  if (!email.includes("@")) return undefined;
  return getDb()
    .prepare(
      `SELECT u.id, u.name, u.login, u.branch_id, COALESCE(s.name, '') AS sector_name
         FROM users u
         LEFT JOIN sectors s ON s.id = u.sector_id
        WHERE lower(u.email) = lower(?)`,
    )
    .get(email.trim()) as IntakeSender | undefined;
}

/** Mesma linha do cadastro de `findSender`, agora pelo id do usuário. */
function findSenderById(id: number): IntakeSender | undefined {
  return getDb()
    .prepare(
      `SELECT u.id, u.name, u.login, u.branch_id, COALESCE(s.name, '') AS sector_name
         FROM users u
         LEFT JOIN sectors s ON s.id = u.sector_id
        WHERE u.id = ?`,
    )
    .get(id) as IntakeSender | undefined;
}

/**
 * A mensagem já foi lida alguma vez. Vale também para as dispensadas e para as
 * apagadas da lixeira: essas continuam guardadas justamente para a próxima
 * leitura ignorar a mensagem e ela não voltar para a caixa de entrada. O estado
 * da dispensa vem junto para o Teams saber quando reabrir a conversa.
 */
function knownItem(
  userId: number,
  source: string,
  externalId: string,
): { id: number; received_at: string | null; dismissed_at: string } | undefined {
  return getDb()
    .prepare(
      `SELECT id, received_at, dismissed_at FROM microsoft_intake_items
        WHERE user_id = ? AND source = ? AND external_id = ?`,
    )
    .get(userId, source, externalId) as
    | { id: number; received_at: string | null; dismissed_at: string }
    | undefined;
}

/**
 * Volta a conversa dispensada do Teams para a caixa de entrada: o id da entrada é
 * o do chat, então uma mensagem nova nele reabre a mesma linha em vez de criar
 * outra. No WhatsApp cada mensagem já é uma entrada nova.
 */
function reopenTeamsItem(item: {
  id: number;
  receivedAt: string;
  subject: string;
}): void {
  getDb()
    .prepare(
      `UPDATE microsoft_intake_items
          SET dismissed_at = '', received_at = ?, subject = ?
        WHERE id = ?`,
    )
    .run(item.receivedAt || null, item.subject.slice(0, 200), item.id);
}

function rememberItem(input: {
  userId: number;
  source: IntakeKind;
  externalId: string;
  senderEmail: string;
  subject: string;
  receivedAt: string;
}): void {
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO microsoft_intake_items (
         user_id, source, external_id, sender_email, subject, received_at,
         ticket_id, skipped_reason, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, NULL, '', ?)`,
    )
    .run(
      input.userId,
      input.source,
      input.externalId,
      input.senderEmail.slice(0, 200),
      input.subject.slice(0, 200),
      input.receivedAt || null,
      new Date().toISOString(),
    );
}

/**
 * Lê as entradas do usuário e registra as mensagens novas. Nenhum chamado é
 * aberto aqui: a verificação só alimenta a lista, e o chamado nasce no clique
 * em “Gerar chamado”.
 */
export async function syncMicrosoftIntake(input: {
  userId: number;
  source?: IntakeSource;
  limit?: number;
}): Promise<IntakeSyncResult> {
  const { userId } = input;
  const source = input.source ?? "ambos";
  const limit = Math.min(10, Math.max(1, input.limit ?? 5));

  const connection = microsoftConnection(userId);
  if (!connection.connected) {
    return {
      ok: false,
      created: 0,
      error:
        "A conta Microsoft não está vinculada. Use “Conectar conta Microsoft” na configuração da Microsoft (I.A.).",
    };
  }

  const token = await microsoftAccessToken(userId);
  if (!token) {
    return {
      ok: false,
      created: 0,
      error:
        connection.lastError ||
        "Não foi possível obter o token da conta Microsoft. Vincule a conta de novo.",
    };
  }

  const account = getDb()
    .prepare(
      "SELECT account_id, last_sync_at FROM microsoft_accounts WHERE user_id = ?",
    )
    .get(userId) as { account_id: string; last_sync_at: string | null } | undefined;
  const since = sinceIso(account?.last_sync_at ?? null);

  const items: IncomingItem[] = [];
  // A caixa de saída e o WhatsApp têm leitura própria, pedida na tela de cada um.
  if (source === "email" || source === "ambos") {
    for (const email of await listMicrosoftEmails(token, since, limit)) {
      items.push({
        source: "email",
        externalId: email.id,
        senderEmail: email.fromEmail,
        subject: email.subject,
        body: email.body,
        receivedAt: email.receivedAt,
      });
    }
  }
  if (source === "teams" || source === "ambos") {
    for (const chat of await listMicrosoftChats(token, since, limit, account?.account_id ?? "")) {
      items.push({
        source: "teams",
        externalId: chat.id,
        senderEmail: chat.senderEmail,
        subject: chat.senderName,
        body: chat.body,
        receivedAt: chat.sentAt,
      });
    }
  }
  if (source === "email-out") {
    for (const email of await listMicrosoftSentEmails(token, since, limit)) {
      items.push({
        source: "email-out",
        externalId: email.id,
        senderEmail: email.recipients,
        subject: email.subject,
        body: email.body,
        receivedAt: email.sentAt,
      });
    }
  }

  let created = 0;
  const startedAt = new Date().toISOString();

  for (const item of items.slice(0, limit)) {
    if (!item.externalId) continue;
    const known = knownItem(userId, item.source, item.externalId);
    if (known) {
      // Chat do Teams com mensagem nova depois da dispensa: volta para a lista.
      const previousAt = Date.parse(known.received_at ?? "");
      const newer =
        Boolean(known.dismissed_at) &&
        (!Number.isFinite(previousAt) || Date.parse(item.receivedAt) > previousAt);
      if (item.source === "teams" && newer) {
        reopenTeamsItem({ id: known.id, receivedAt: item.receivedAt, subject: item.subject });
      }
      continue;
    }
    rememberItem({
      userId,
      source: item.source,
      externalId: item.externalId,
      senderEmail: item.senderEmail,
      subject: item.subject,
      receivedAt: item.receivedAt,
    });
    created += 1;
  }

  getDb()
    .prepare("UPDATE microsoft_accounts SET last_sync_at = ?, last_error = '' WHERE user_id = ?")
    .run(startedAt, userId);
  markSync(source, startedAt);

  return { ok: true, created, error: "" };
}

/**
 * Lê as mensagens recebidas pelo WhatsApp guardadas pelo webhook e registra cada
 * uma na caixa de entrada do módulo. Nenhum chamado é aberto aqui: ele nasce no
 * clique em “Gerar chamado”, como nas caixas de entrada de e-mail e Teams.
 */
export async function syncWhatsappIntake(input: {
  userId: number;
  limit?: number;
}): Promise<IntakeSyncResult> {
  const limit = Math.min(20, Math.max(1, input.limit ?? 5));
  const rows = getDb()
    .prepare(
      `SELECT id, phone, name, body, received_at
         FROM whatsapp_messages
        WHERE COALESCE(direction, 'in') = 'in'
        ORDER BY id DESC
        LIMIT ?`,
    )
    .all(limit) as Array<{
    id: number;
    phone: string;
    name: string;
    body: string;
    received_at: string;
  }>;

  let created = 0;
  for (const row of rows) {
    const externalId = `wa:${row.id}`;
    if (knownItem(input.userId, "whatsapp", externalId)) continue;
    rememberItem({
      userId: input.userId,
      source: "whatsapp",
      externalId,
      senderEmail: row.phone,
      subject: row.name || row.phone,
      receivedAt: row.received_at,
    });
    created += 1;
  }

  markSync("whatsapp", new Date().toISOString());
  return { ok: true, created, error: "" };
}

/** O intervalo de um canal já passou desde a última verificação dele. */
function intervalDue(setting: string, minutes: number): boolean {
  const last = (getSetting(setting) ?? "").trim();
  if (!last) return true;
  const time = new Date(last).getTime();
  if (Number.isNaN(time)) return true;
  return Date.now() - time >= minutes * 60 * 1000;
}

/**
 * Canais com o intervalo vencido. O e-mail usa o tempo das Configurações de
 * e-mail e o Teams o das Configurações do Teams; cada um roda no seu ritmo.
 */
function dueSources(): Array<"email" | "teams"> {
  const sources: Array<"email" | "teams"> = [];
  if (intervalDue(AUTO_SYNC_EMAIL_SETTING, microsoftAnalysisMinutes())) sources.push("email");
  if (intervalDue(AUTO_SYNC_TEAMS_SETTING, teamsAnalysisMinutes())) sources.push("teams");
  return sources;
}

/** A verificação automática está ligada e algum canal já passou o seu intervalo. */
export function microsoftAutoSyncDue(): boolean {
  return isMicrosoftAutoSyncEnabled() && dueSources().length > 0;
}

async function runAutoSync(sources: Array<"email" | "teams">): Promise<void> {
  for (const userId of listMicrosoftAutoSyncUsers(2)) {
    for (const source of sources) {
      try {
        await syncMicrosoftIntake({ userId, source, limit: 3 });
      } catch (error) {
        const message = error instanceof Error ? error.message : "erro desconhecido";
        console.warn(
          `[entrada] verificação automática falhou para o usuário #${userId} (${source}): ${message}`,
        );
      }
    }
  }
}

/**
 * Agenda a verificação automática depois da resposta da página. O horário do
 * último ciclo é gravado antes, para duas páginas abertas ao mesmo tempo não
 * rodarem a rotina em dobro.
 */
export function queueMicrosoftAutoSync(): void {
  if (!isMicrosoftAutoSyncEnabled()) return;
  const sources = dueSources();
  if (!sources.length) return;
  markSync(sources.length === 2 ? "ambos" : sources[0], new Date().toISOString());
  try {
    after(() => runAutoSync(sources));
  } catch {
    // Fora de uma requisição (script ou teste): não agenda.
  }
}

/** Motivo da falha ao preparar o chamado, usado na mensagem da caixa de entrada. */
export type IntakeFailure = "registro" | "conta";

export interface IntakePrepareResult {
  ok: boolean;
  /** Chamado já aberto para esta entrada (nada a preparar). */
  ticketId: number | null;
  error: string;
  failure: IntakeFailure | null;
}

/**
 * Quem escreveu a mensagem, no cadastro: o remetente do e-mail ou do chat, o dono da
 * conta nos e-mails enviados (ele é quem escreveu) e o dono do telefone no WhatsApp,
 * que chega só com o número do contato.
 *
 * O chamado aberto por uma entrada fica com essa pessoa como solicitante, então ela
 * encontra em Chamados tudo o que abriu por e-mail, Teams e WhatsApp.
 */
function requesterOf(row: { source: IntakeKind; sender_email: string }, userId = 0): IntakeSender | undefined {
  if (row.source === "email-out") {
    const owner = userId ? accountOwner(userId) : undefined;
    return findSender(owner?.email ?? "");
  }
  if (row.source === "whatsapp") {
    const ownerId = whatsappUserByPhone(row.sender_email);
    return ownerId ? findSenderById(ownerId) : undefined;
  }
  return findSender(row.sender_email);
}

/** Conta Microsoft dona dos e-mails enviados que este usuário lê. */
function accountOwner(userId: number): { email: string; name: string } | undefined {
  return getDb()
    .prepare(
      "SELECT account_email AS email, account_name AS name FROM microsoft_accounts WHERE user_id = ?",
    )
    .get(userId) as { email: string; name: string } | undefined;
}

/**
 * Texto que a IA lê no WhatsApp (`wa:<id>`): a conversa inteira do dia da
 * mensagem, com o que o cliente mandou e o que a equipe enviou. A leitura vem do
 * código (`whatsappDayConversation`); o prompt das configurações só orienta a análise.
 */
function whatsappMessageText(externalId: string): string {
  const id = Number(externalId.replace(/^wa:/, ""));
  if (!Number.isFinite(id) || id <= 0) return "";
  const row = getDb()
    .prepare("SELECT phone, name, body FROM whatsapp_messages WHERE id = ?")
    .get(id) as { phone: string; name: string; body: string } | undefined;
  if (!row) return "";

  const history = whatsappMessageHistory(externalId);
  return [
    row.name ? `Contato: ${row.name}` : "",
    row.phone ? `Número: ${row.phone}` : "",
    history.text || row.body,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Análise guardada na entrada para abrir o modal do chamado sem outra consulta. */
interface StoredAnalysis {
  intake: TicketIntake;
  text: string;
  analyzedAt: string;
}

interface IntakeRow {
  id: number;
  source: IntakeKind;
  external_id: string;
  sender_email: string;
  subject: string;
  received_at: string | null;
  ticket_id: number | null;
  analysis: string;
  dismissed_at: string;
}

function loadItem(userId: number, itemId: number): IntakeRow | undefined {
  if (!Number.isFinite(itemId) || itemId <= 0) return undefined;
  return getDb()
    .prepare(
      `SELECT id, source, external_id, sender_email, subject, received_at, ticket_id, analysis,
              dismissed_at
         FROM microsoft_intake_items
        WHERE id = ? AND user_id = ?`,
    )
    .get(itemId, userId) as IntakeRow | undefined;
}

/**
 * Prepara o chamado de uma entrada já lida: a IA lê a mensagem e todo o
 * histórico de respostas e encaminhamentos relacionados (e-mail) ou do chat
 * 1:1 (Teams), e a análise fica guardada na entrada. O chamado só é criado
 * depois, quando o administrador/técnico confere e envia o modal.
 */
export async function prepareIntakeTicket(input: {
  userId: number;
  itemId: number;
}): Promise<IntakePrepareResult> {
  const row = loadItem(input.userId, input.itemId);
  if (!row) {
    return {
      ok: false,
      ticketId: null,
      error: "Entrada não encontrada.",
      failure: "registro",
    };
  }
  if (row.ticket_id) {
    return { ok: true, ticketId: row.ticket_id, error: "", failure: null };
  }
  if (row.dismissed_at) {
    return {
      ok: false,
      ticketId: null,
      error:
        "A entrada está dispensada. Restaure em E-mail dispensados para gerar o chamado.",
      failure: "registro",
    };
  }

  // O WhatsApp não usa a conta Microsoft: o texto vem da mensagem guardada pelo webhook.
  const token =
    row.source === "whatsapp" ? null : await microsoftAccessToken(input.userId);
  if (row.source !== "whatsapp" && !token) {
    return {
      ok: false,
      ticketId: null,
      error: "A conta Microsoft não está vinculada ou a autorização expirou.",
      failure: "conta",
    };
  }

  // Histórico completo da conversa: todos os e-mails, o chat ou a mensagem do WhatsApp.
  const history =
    row.source === "whatsapp"
      ? whatsappMessageText(row.external_id)
      : row.source === "teams"
        ? await microsoftChatThreadText(token ?? "", row.external_id)
        : await microsoftEmailThreadText(token ?? "", row.external_id);
  const text = (history || row.subject).trim().slice(0, 20_000);

  const sender = requesterOf(row, input.userId);
  const intake = await classifyTicketText(text, {
    equipment: sender ? listEquipmentByUser(sender.id) : undefined,
    requesterName: sender?.name,
    instructions:
      row.source === "teams"
        ? teamsIntakeInstructions()
        : row.source === "whatsapp"
          ? whatsappIntakeInstructions()
          : row.source === "email-out"
            ? emailOutgoingInstructions()
            : microsoftIntakeInstructions(),
    task: row.source === "teams" ? "teams" : row.source === "whatsapp" ? "whatsapp" : "email",
  });

  const stored: StoredAnalysis = {
    intake,
    text,
    analyzedAt: new Date().toISOString(),
  };
  getDb()
    .prepare("UPDATE microsoft_intake_items SET analysis = ?, skipped_reason = '' WHERE id = ?")
    .run(JSON.stringify(stored), row.id);

  return { ok: true, ticketId: null, error: "", failure: null };
}

/** Tudo o que o modal do chamado precisa para abrir preenchido pela IA. */
export interface IntakePrefill {
  itemId: number;
  source: IntakeKind;
  senderEmail: string;
  senderName: string;
  subject: string;
  receivedAt: string;
  description: string;
  intake: TicketIntake;
  requester: {
    id: number;
    name: string;
    login: string;
    sectorName: string;
    branchId: number | null;
  } | null;
  /** Texto da origem mostrado no modal e gravado no histórico do chamado. */
  note: string;
}

/** Lê a análise já preparada da entrada; sem análise, não há modal preenchido. */
export function readIntakePrefill(userId: number, itemId: number): IntakePrefill | undefined {
  const row = loadItem(userId, itemId);
  if (!row || row.ticket_id) return undefined;

  let stored: StoredAnalysis;
  try {
    stored = JSON.parse(row.analysis) as StoredAnalysis;
  } catch {
    return undefined;
  }
  if (!stored?.intake || typeof stored.text !== "string") return undefined;

  const sender = requesterOf(row, userId);
  return {
    itemId: row.id,
    source: row.source,
    senderEmail: row.sender_email,
    senderName: row.subject,
    subject: stored.intake.subject || row.subject,
    receivedAt: row.received_at ?? "",
    description: stored.text,
    intake: stored.intake,
    requester: sender
      ? {
          id: sender.id,
          name: sender.name,
          login: sender.login,
          sectorName: sender.sector_name,
          branchId: sender.branch_id,
        }
      : null,
    note:
      row.source === "teams"
        ? `Recebido pelo Teams de ${row.sender_email || row.subject || "participante sem e-mail"}`
        : row.source === "whatsapp"
          ? `Recebido pelo WhatsApp de ${row.sender_email || "número sem identificação"}`
          : row.source === "email-out"
            ? `E-mail enviado por ${accountOwner(userId)?.email || "conta vinculada"} para ${row.sender_email || "destinatário sem e-mail"}`
            : `Recebido por e-mail de ${row.sender_email || "remetente sem e-mail"}`,
  };
}

/**
 * Resumo das requisições de compra do mês na caixa de entrada de e-mails: soma
 * os valores totais (`purchaseAmount`) das entradas analisadas que a IA marcou
 * como requisição de compra, ignorando as dispensadas e as repetidas.
 */
export interface PurchaseMonthSummary {
  /** Mês no formato "dezembro de 2026". */
  label: string;
  /** Quantas requisições de compra entraram no total. */
  count: number;
  /** Soma dos valores em reais. */
  total: number;
}

export function emailPurchaseMonthSummary(userId: number, now = new Date()): PurchaseMonthSummary {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
  const rows = getDb()
    .prepare(
      `SELECT analysis, received_at, created_at
         FROM microsoft_intake_items
        WHERE user_id = ? AND source = 'email' AND dismissed_at = ''`,
    )
    .all(userId) as Array<{ analysis: string; received_at: string | null; created_at: string }>;

  let count = 0;
  let total = 0;
  for (const row of rows) {
    const when = row.received_at || row.created_at;
    if (!when || when < start || when >= end) continue;
    let stored: StoredAnalysis | undefined;
    try {
      stored = JSON.parse(row.analysis) as StoredAnalysis;
    } catch {
      continue;
    }
    const intake = stored?.intake;
    if (!intake || intake.create === false) continue;
    const amount = typeof intake.purchaseAmount === "number" ? intake.purchaseAmount : 0;
    if (amount <= 0) continue;
    count += 1;
    total += amount;
  }

  const month = now.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return {
    label: month.charAt(0).toUpperCase() + month.slice(1),
    count,
    total: Math.round(total * 100) / 100,
  };
}

/**
 * Prepara a entrada analisada para a tela de confirmação do chamado: o clique em
 * “Gerar chamado” abre o resumo do chamado já preenchido pela IA, e o formulário
 * de edição só aparece em “Editar chamado”. Nada vai para a equipe antes da
 * confirmação.
 */
export function createIntakeTicketDraft(userId: number, itemId: number): number | undefined {
  const prefill = readIntakePrefill(userId, itemId);
  if (!prefill) return undefined;

  const fallbackRequester = getDb()
    .prepare("SELECT id, name FROM users WHERE id = ?")
    .get(userId) as { id: number; name: string } | undefined;
  const requester = prefill.requester ?? fallbackRequester;
  const intake = prefill.intake;

  const payload: TicketDraftPayload = {
    subject: prefill.subject,
    description: prefill.description,
    priority: intake.prioritySlug,
    channel:
      prefill.source === "teams"
        ? "teams"
        : prefill.source === "whatsapp"
          ? whatsappChannelSlug()
          : "email",
    requesterId: requester?.id ?? userId,
    requesterName: requester?.name ?? "",
    teamId: intake.teamId,
    teamName: intake.teamName || "Sem fila",
    categoryId: intake.categoryId,
    categoryName: intake.categoryName,
    equipmentId: intake.equipmentId,
    equipmentName: intake.equipmentName,
    sectorId: null,
    sectorName: "",
    branchId: prefill.requester?.branchId ?? intake.branchId,
    branchName: intake.branchName,
    createdDetail: prefill.note,
    customValues: [],
    intakeItemId: prefill.itemId,
    intakeSource: prefill.source,
    // Remetente já cadastrado: o solicitante entra definido e a confirmação não
    // mostra a busca de solicitante.
    requesterLocked: Boolean(prefill.requester),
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
  };

  // O rascunho temporário anterior deste usuário sai antes, como no envio do
  // formulário, para não acumular confirmações abertas.
  deleteUserDrafts(userId, { removeFiles: true, onlyUnsaved: true });
  return createTicketDraft({
    createdBy: userId,
    requesterId: payload.requesterId,
    payload,
    attachments: [],
  });
}
/** Marca das entradas apagadas de vez: ficam fora das listas, mas seguem conhecidas. */
const PURGED_MARK = "apagado";

/** Uma entrada dispensada: saiu da caixa de entrada sem gerar chamado. */
export interface DismissedIntakeItem {
  id: number;
  source: IntakeKind;
  sender_email: string;
  subject: string;
  received_at: string | null;
  created_at: string;
  dismissed_at: string;
}

/**
 * Dispensa a entrada: a mensagem sai da caixa de entrada e passa a aparecer em
 * E-mail dispensados, de onde pode voltar. Só vale para entrada ainda sem chamado.
 */
export function dismissIntakeItem(input: { userId: number; itemId: number }): boolean {
  if (!Number.isFinite(input.itemId) || input.itemId <= 0) return false;
  const result = getDb()
    .prepare(
      `UPDATE microsoft_intake_items
          SET dismissed_at = ?, skipped_reason = ''
        WHERE id = ? AND user_id = ? AND ticket_id IS NULL`,
    )
    .run(new Date().toISOString(), input.itemId, input.userId);
  return Number(result.changes) > 0;
}

/** Devolve a entrada dispensada para a caixa de entrada. */
export function restoreDismissedIntakeItem(input: {
  userId: number;
  itemId: number;
}): boolean {
  if (!Number.isFinite(input.itemId) || input.itemId <= 0) return false;
  const result = getDb()
    .prepare(
      `UPDATE microsoft_intake_items
          SET dismissed_at = ''
        WHERE id = ? AND user_id = ? AND dismissed_at <> '' AND ticket_id IS NULL
          AND skipped_reason <> '${PURGED_MARK}'`,
    )
    .run(input.itemId, input.userId);
  return Number(result.changes) > 0;
}

/**
 * Apaga de vez uma entrada dispensada: ela sai da lixeira e não volta mais para a
 * caixa de entrada. O registro fica guardado (fora das listas) para a mensagem
 * ser ignorada nas próximas leituras e nunca reaparecer como entrada nova.
 */
export function purgeDismissedIntakeItem(input: { userId: number; itemId: number }): boolean {
  if (!Number.isFinite(input.itemId) || input.itemId <= 0) return false;
  const result = getDb()
    .prepare(
      `UPDATE microsoft_intake_items
          SET skipped_reason = '${PURGED_MARK}'
        WHERE id = ? AND user_id = ? AND dismissed_at <> '' AND ticket_id IS NULL`,
    )
    .run(input.itemId, input.userId);
  return Number(result.changes) > 0;
}

/** Entradas dispensadas de um canal, da mais recente para a mais antiga. */
export function listDismissedIntakeItems(
  userId: number,
  source: IntakeKind = "email",
): DismissedIntakeItem[] {
  return getDb()
    .prepare(
      `SELECT id, source, sender_email, subject, received_at, created_at, dismissed_at
         FROM microsoft_intake_items
        WHERE user_id = ? AND source = ? AND dismissed_at <> ''
          AND skipped_reason <> '${PURGED_MARK}'
        ORDER BY dismissed_at DESC, id DESC`,
    )
    .all(userId, source) as unknown as DismissedIntakeItem[];
}
