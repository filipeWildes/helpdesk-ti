import { getDb } from "./db";
import { removeUpload } from "./uploads";

/** Anexo já gravado em disco, aguardando confirmação do chamado. */
export interface TicketDraftAttachment {
  fileName: string;
  storedName: string;
  mimeType: string;
  size: number;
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
  createdDetail: string;
  customValues: Array<{ fieldId: number; value: string }>;
}

export interface TicketDraft {
  id: number;
  createdBy: number;
  requesterId: number;
  createdAt: string;
  payload: TicketDraftPayload;
  attachments: TicketDraftAttachment[];
}

interface DraftRow {
  id: number;
  created_by: number;
  requester_id: number;
  payload: string;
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
}): number {
  const db = getDb();
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      "INSERT INTO ticket_drafts (created_by, requester_id, payload, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(input.createdBy, input.requesterId, JSON.stringify(input.payload), createdAt);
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
 * Apaga o rascunho e, quando pedido, também os arquivos enviados.
 * Na confirmação os arquivos passam a pertencer ao chamado, então são preservados.
 */
export function deleteTicketDraft(id: number, options: { removeFiles?: boolean } = {}): void {
  const draft = getTicketDraft(id);
  if (!draft) return;
  const db = getDb();
  if (options.removeFiles) {
    for (const attachment of draft.attachments) {
      removeUpload(`/uploads/${attachment.storedName}`);
    }
  }
  db.prepare("DELETE FROM ticket_draft_attachments WHERE draft_id = ?").run(draft.id);
  db.prepare("DELETE FROM ticket_drafts WHERE id = ?").run(draft.id);
}

/** Evita rascunhos órfãos quando o mesmo usuário reenvia o formulário. */
export function deleteUserDrafts(userId: number): void {
  const rows = getDb()
    .prepare("SELECT id FROM ticket_drafts WHERE created_by = ?")
    .all(userId) as unknown as Array<{ id: number }>;
  for (const row of rows) {
    deleteTicketDraft(row.id, { removeFiles: true });
  }
}
