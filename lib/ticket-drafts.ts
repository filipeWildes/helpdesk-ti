import { getDb } from "./db";
import { uploadPublicPath } from "./types";
import { removeUpload } from "./uploads";

/** Anexo já gravado em disco, aguardando confirmação do chamado. */
export interface TicketDraftAttachment {
  fileName: string;
  storedName: string;
  mimeType: string;
  size: number;
}

/** Análise que enquadrou o chamado, exibida na confirmação antes do envio. */
export interface TicketDraftAnalysis {
  /** Motor que respondeu: I.A. externa ou regras locais de palavras-chave. */
  source: "ia" | "local";
  /** Provedor da I.A. (slug); nulo quando a análise foi local. */
  provider: string | null;
  criticality: string;
  priorityName: string;
  categoryName: string;
  teamName: string;
  equipmentName: string;
  branchName: string;
  confidence: number;
  reasons: string[];
}

/** Tudo o que a triagem resolveu na abertura, guardado até o solicitante confirmar. */
export interface TicketDraftPayload {
  subject: string;
  description: string;
  priority: string;
  channel: string;
  requesterId: number;
  requesterName: string;
  teamId: number | null;
  teamName: string;
  categoryId: number | null;
  categoryName: string;
  equipmentId: number | null;
  equipmentName: string;
  sectorId: number | null;
  sectorName: string;
  /** Filial escolhida na abertura (padrão: a do solicitante). */
  branchId: number | null;
  branchName: string;
  createdDetail: string;
  customValues: Array<{ fieldId: number; value: string }>;
  /** O relato exibido foi revisado pela IA a pedido do solicitante. */
  aiRevised?: boolean;
  /** Máquina de onde o chamado foi aberto, copiada para o chamado na confirmação. */
  requesterHost?: string;
  /** Entrada do Microsoft 365 (e-mail ou Teams) que originou o chamado. */
  intakeItemId?: number | null;
  /** Canal da entrada que originou o rascunho. */
  intakeSource?: "email" | "email-out" | "teams" | "whatsapp";
  /** Remetente já cadastrado: o solicitante entra fixo, sem caixa de busca. */
  requesterLocked?: boolean;
  /** Classificação aplicada na análise, mostrada na confirmação do chamado. */
  analysis?: TicketDraftAnalysis;
}

export interface TicketDraft {
  id: number;
  createdBy: number;
  requesterId: number;
  createdAt: string;
  /** Rascunho salvo de propósito pelo usuário; os temporários da revisão ficam em 0. */
  saved: boolean;
  /** Data da exclusão: preenchida só quando o rascunho está na lixeira. */
  deletedAt: string | null;
  payload: TicketDraftPayload;
  attachments: TicketDraftAttachment[];
}

interface DraftRow {
  id: number;
  created_by: number;
  requester_id: number;
  payload: string;
  saved: number;
  deleted_at: string | null;
  created_at: string;
}

interface DraftAttachmentRow {
  file_name: string;
  stored_name: string;
  mime_type: string;
  size: number;
}

/** Guarda o chamado como rascunho; nada aparece para a equipe até a confirmação. */
export function createTicketDraft(input: {
  createdBy: number;
  requesterId: number;
  payload: TicketDraftPayload;
  attachments: TicketDraftAttachment[];
  /** Salvo de propósito pelo usuário (aparece na lista de rascunhos). */
  saved?: boolean;
}): number {
  const db = getDb();
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      "INSERT INTO ticket_drafts (created_by, requester_id, payload, saved, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(
      input.createdBy,
      input.requesterId,
      JSON.stringify(input.payload),
      input.saved ? 1 : 0,
      createdAt,
    );
  const draftId = Number(result.lastInsertRowid);
  const insertAttachment = db.prepare(
    "INSERT INTO ticket_draft_attachments (draft_id, file_name, stored_name, mime_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  );
  for (const attachment of input.attachments) {
    insertAttachment.run(
      draftId,
      attachment.fileName,
      attachment.storedName,
      attachment.mimeType,
      attachment.size,
      createdAt,
    );
  }
  return draftId;
}

export function getTicketDraft(id: number): TicketDraft | undefined {
  if (!Number.isFinite(id) || id <= 0) return undefined;
  const db = getDb();
  const row = db.prepare("SELECT * FROM ticket_drafts WHERE id = ?").get(id) as
    | DraftRow
    | undefined;
  if (!row) return undefined;
  const attachments = db
    .prepare(
      "SELECT file_name, stored_name, mime_type, size FROM ticket_draft_attachments WHERE draft_id = ? ORDER BY id",
    )
    .all(row.id) as unknown as DraftAttachmentRow[];
  return {
    id: row.id,
    createdBy: row.created_by,
    requesterId: row.requester_id,
    createdAt: row.created_at,
    saved: row.saved === 1,
    deletedAt: row.deleted_at ?? null,
    payload: JSON.parse(row.payload) as TicketDraftPayload,
    attachments: attachments.map((attachment) => ({
      fileName: attachment.file_name,
      storedName: attachment.stored_name,
      mimeType: attachment.mime_type,
      size: attachment.size,
    })),
  };
}

/**
 * Rascunhos salvos de propósito, do mais recente para o mais antigo (do autor ou de
 * todos). O rascunho temporário da revisão e os excluídos não entram na lista.
 */
export function listTicketDrafts(createdBy?: number): TicketDraft[] {
  const rows = getDb()
    .prepare(
      `SELECT id FROM ticket_drafts
        WHERE saved = 1 AND deleted_at IS NULL ${createdBy ? "AND created_by = ?" : ""}
        ORDER BY created_at DESC, id DESC`,
    )
    .all(...(createdBy ? [createdBy] : [])) as unknown as Array<{ id: number }>;
  return rows.flatMap((row) => {
    const draft = getTicketDraft(row.id);
    return draft ? [draft] : [];
  });
}

/**
 * Rascunhos excluídos (lixeira), do mais recente para o mais antigo. Sem `createdBy`
 * o administrador vê a lixeira de todos.
 */
export function listDeletedTicketDrafts(createdBy?: number): TicketDraft[] {
  const rows = getDb()
    .prepare(
      `SELECT id FROM ticket_drafts
        WHERE deleted_at IS NOT NULL ${createdBy ? "AND created_by = ?" : ""}
        ORDER BY deleted_at DESC, id DESC`,
    )
    .all(...(createdBy ? [createdBy] : [])) as unknown as Array<{ id: number }>;
  return rows.flatMap((row) => {
    const draft = getTicketDraft(row.id);
    return draft ? [draft] : [];
  });
}

/** Quantos rascunhos salvos o usuário tem (os temporários da revisão não contam). */
export function countTicketDrafts(createdBy: number): number {
  return (
    getDb()
      .prepare(
        "SELECT COUNT(*) AS total FROM ticket_drafts WHERE saved = 1 AND deleted_at IS NULL AND created_by = ?",
      )
      .get(createdBy) as { total: number }
  ).total;
}

/** Quantos rascunhos deste usuário estão na lixeira. */
export function countDeletedTicketDrafts(createdBy: number): number {
  return (
    getDb()
      .prepare(
        "SELECT COUNT(*) AS total FROM ticket_drafts WHERE deleted_at IS NOT NULL AND created_by = ?",
      )
      .get(createdBy) as { total: number }
  ).total;
}

/** Atualiza o conteúdo do rascunho (ex.: troca do solicitante na confirmação). */
export function updateTicketDraftPayload(id: number, payload: TicketDraftPayload): void {
  getDb()
    .prepare("UPDATE ticket_drafts SET payload = ?, requester_id = ? WHERE id = ?")
    .run(JSON.stringify(payload), payload.requesterId, id);
}

/** Marca o rascunho como salvo, para ele aparecer na lista de rascunhos. */
export function markTicketDraftSaved(id: number): void {
  getDb().prepare("UPDATE ticket_drafts SET saved = 1 WHERE id = ?").run(id);
}

/** Move o rascunho para a lixeira, preservando o conteúdo e os anexos. */
export function trashTicketDraft(id: number): void {
  getDb()
    .prepare("UPDATE ticket_drafts SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL")
    .run(new Date().toISOString(), id);
}

/** Devolve o rascunho da lixeira para a lista de rascunhos do usuário. */
export function restoreTicketDraft(id: number): void {
  getDb().prepare("UPDATE ticket_drafts SET deleted_at = NULL WHERE id = ?").run(id);
}

/**
 * Apaga o rascunho e, quando pedido, também os arquivos enviados.
 * Na confirmação os arquivos passam a pertencer ao chamado, então são preservados.
 */
export function deleteTicketDraft(id: number, options: { removeFiles?: boolean } = {}): void {
  const draft = getTicketDraft(id);
  if (!draft) return;
  const db = getDb();
  if (options.removeFiles) {
    for (const attachment of draft.attachments) {
      removeUpload(uploadPublicPath(attachment.storedName));
    }
  }
  db.prepare("DELETE FROM ticket_draft_attachments WHERE draft_id = ?").run(draft.id);
  db.prepare("DELETE FROM ticket_drafts WHERE id = ?").run(draft.id);
}

/**
 * Evita rascunhos temporários órfãos quando o mesmo usuário reenvia o formulário.
 * Com `onlyUnsaved` os rascunhos salvos de propósito são preservados, para
 * continuarem disponíveis na lista de rascunhos.
 * `keepDraftId` preserva o rascunho em edição (e seus anexos) para o novo envio.
 */
export function deleteUserDrafts(
  userId: number,
  options: { removeFiles?: boolean; keepDraftId?: number; onlyUnsaved?: boolean } = {},
): void {
  const rows = getDb()
    .prepare(
      `SELECT id FROM ticket_drafts WHERE created_by = ?${options.onlyUnsaved ? " AND saved = 0" : ""}`,
    )
    .all(userId) as unknown as Array<{ id: number }>;
  for (const row of rows) {
    if (options.keepDraftId && row.id === options.keepDraftId) continue;
    deleteTicketDraft(row.id, { removeFiles: options.removeFiles ?? true });
  }
}
