/**
 * Envio do arquivo de backup em pedaços.
 *
 * A Vercel recusa qualquer requisição acima de 4,5 MB antes de ela chegar ao sistema
 * (`413 FUNCTION_PAYLOAD_TOO_LARGE`). Por isso a tela de restauração manda o arquivo em
 * pedaços de 1 MB; cada pedaço vira uma linha em `backup_upload_parts` e o último passo
 * junta tudo e restaura. Assim o tamanho do backup deixa de ser um limite.
 */

import { restoreBackup, type BackupPayload } from "./backup";
import { getDb } from "./db";

/** Tamanho máximo de cada pedaço, em caracteres do arquivo (1 MB). */
export const MAX_PART_CHARS = 1024 * 1024;
/** Limite de pedaços por envio: 500 MB de arquivo. */
export const MAX_PARTS = 500;

export interface BackupPartInput {
  uploadId: string;
  part: number;
  total: number;
  data: string;
}

/** Grava um pedaço e devolve quantos já chegaram. */
export function saveBackupPart(input: BackupPartInput): number {
  const db = getDb();
  db.prepare(
    `INSERT INTO backup_uploads (id, total, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET total = excluded.total`,
  ).run(input.uploadId, input.total, new Date().toISOString());
  db.prepare(
    `INSERT INTO backup_upload_parts (upload_id, part, data) VALUES (?, ?, ?)
     ON CONFLICT(upload_id, part) DO UPDATE SET data = excluded.data`,
  ).run(input.uploadId, input.part, input.data);
  const row = db
    .prepare("SELECT COUNT(*) AS n FROM backup_upload_parts WHERE upload_id = ?")
    .get(input.uploadId) as { n: number };
  return Number(row.n);
}

/** Junta os pedaços na ordem e devolve o texto do arquivo. */
export function assembleBackup(uploadId: string): string {
  const rows = getDb()
    .prepare("SELECT part, data FROM backup_upload_parts WHERE upload_id = ? ORDER BY part")
    .all(uploadId) as Array<{ part: number; data: string }>;
  if (!rows.length) throw new Error("Nenhum pedaço do arquivo chegou ao servidor.");
  return rows.map((row) => row.data).join("");
}

/** Apaga os pedaços de um envio (depois de restaurar ou ao desistir). */
export function clearBackupUpload(uploadId: string): void {
  const db = getDb();
  db.prepare("DELETE FROM backup_upload_parts WHERE upload_id = ?").run(uploadId);
  db.prepare("DELETE FROM backup_uploads WHERE id = ?").run(uploadId);
}

/** Apaga pedaços de envios abandonados há mais de um dia. */
export function clearOldBackupUploads(): void {
  const db = getDb();
  const limit = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    "DELETE FROM backup_upload_parts WHERE upload_id IN (SELECT id FROM backup_uploads WHERE created_at < ?)",
  ).run(limit);
  db.prepare("DELETE FROM backup_uploads WHERE created_at < ?").run(limit);
}

/** Junta os pedaços, restaura o banco e limpa o envio. */
export async function restoreFromUpload(uploadId: string): Promise<{ uploads: number }> {
  const text = assembleBackup(uploadId);
  let payload: BackupPayload;
  try {
    payload = JSON.parse(text) as BackupPayload;
  } catch {
    throw new Error("O arquivo enviado não é um JSON válido.");
  }
  const result = await restoreBackup(payload);
  clearBackupUpload(uploadId);
  return result;
}
