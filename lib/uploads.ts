import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const DATA_DIR = process.env.HELPDESK_DATA_DIR ?? path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const ATTACHMENT_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  "application/pdf": ".pdf",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "text/plain": ".txt",
};

function safeExtension(name: string): string {
  const extension = path.extname(name).toLowerCase();
  return /^\.[a-z0-9]{1,8}$/.test(extension) ? extension : "";
}

/** Salva uma foto de cadastro e devolve o caminho público usado no <img>. */
export async function savePhoto(value: FormDataEntryValue | null): Promise<string | null> {
  if (!value || typeof value === "string") return null;
  const file = value as File;
  if (!file.size) return null;
  if (file.size > MAX_UPLOAD_BYTES) return null;
  const extension = IMAGE_TYPES[file.type];
  if (!extension) return null;

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const storedName = `${randomUUID()}${extension}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, storedName), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${storedName}`;
}

/** Salva anexos de chamado, aceitando imagem, PDF e vídeo. */
export async function saveAttachments(values: FormDataEntryValue[]): Promise<Array<{
  fileName: string;
  storedName: string;
  mimeType: string;
  size: number;
}>> {
  const saved: Array<{
    fileName: string;
    storedName: string;
    mimeType: string;
    size: number;
  }> = [];

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  for (const value of values) {
    if (!value || typeof value === "string") continue;
    const file = value as File;
    if (!file.size || file.size > MAX_UPLOAD_BYTES) continue;
    const extension = ATTACHMENT_TYPES[file.type];
    if (!extension) continue;

    const storedName = `${randomUUID()}${extension}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, storedName), Buffer.from(await file.arrayBuffer()));
    saved.push({
      fileName: file.name || `anexo${extension}`,
      storedName,
      mimeType: file.type,
      size: file.size,
    });
  }

  return saved;
}

export function removeUpload(publicPath: string | null | undefined): void {
  if (!publicPath?.startsWith("/uploads/")) return;
  const storedName = path.basename(publicPath);
  if (!/^[a-zA-Z0-9._-]+$/.test(storedName)) return;
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, storedName));
  } catch {
    // Arquivo já removido: não impede a edição do cadastro.
  }
}

export function uploadFilePath(storedName: string): string | null {
  if (!/^[a-zA-Z0-9._-]+$/.test(storedName)) return null;
  const filePath = path.join(UPLOAD_DIR, storedName);
  if (!fs.existsSync(filePath)) return null;
  return filePath;
}

export function uploadMimeType(storedName: string): string {
  const extension = path.extname(storedName).toLowerCase();
  if (extension === ".svg") return "image/svg+xml";
  const found = Object.entries(ATTACHMENT_TYPES).find(([, ext]) => ext === extension);
  return found?.[0] ?? "application/octet-stream";
}
