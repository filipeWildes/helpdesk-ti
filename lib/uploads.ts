import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { del, put } from "@vercel/blob";
import { blobToken } from "./db-connection";

const DATA_DIR = process.env.HELPDESK_DATA_DIR ?? path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/**
 * Pasta dos arquivos no Blob Store. O caminho público continua o mesmo do Blob Store;
 * só os arquivos novos vão para lá. Sem `BLOB_READ_WRITE_TOKEN` (ou o token salvo na
 * tela Banco de dados) o arquivo fica em `data/uploads`, como antes.
 */
const BLOB_PREFIX = "helpdesk";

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

function storeOnDisk(storedName: string, bytes: Buffer): string {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, storedName), bytes);
  return `/uploads/${storedName}`;
}

/**
 * Grava o arquivo e devolve o caminho público: uma URL do Blob Store em produção ou
 * `/uploads/<nome>` na máquina local. Só usa o Blob quando há token de gravação.
 */
async function storeFile(file: File, storedName: string): Promise<string> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const token = blobToken();
  if (!token) return storeOnDisk(storedName, bytes);

  const { url } = await put(`${BLOB_PREFIX}/${storedName}`, bytes, {
    access: "public",
    token,
    contentType: file.type || undefined,
    addRandomSuffix: false,
  });
  return url;
}

/** Salva uma foto de cadastro e devolve o caminho público usado no <img>. */
export async function savePhoto(value: FormDataEntryValue | null): Promise<string | null> {
  if (!value || typeof value === "string") return null;
  const file = value as File;
  if (!file.size) return null;
  if (file.size > MAX_UPLOAD_BYTES) return null;
  const extension = IMAGE_TYPES[file.type];
  if (!extension) return null;

  return storeFile(file, `${randomUUID()}${extension}`);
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

  for (const value of values) {
    if (!value || typeof value === "string") continue;
    const file = value as File;
    if (!file.size || file.size > MAX_UPLOAD_BYTES) continue;
    const extension = ATTACHMENT_TYPES[file.type];
    if (!extension) continue;

    const storedName = `${randomUUID()}${extension}`;
    saved.push({
      fileName: file.name || `anexo${extension}`,
      storedName: await storeFile(file, storedName),
      mimeType: file.type,
      size: file.size,
    });
  }

  return saved;
}

/** Caminho do Blob Store? Só esses arquivos são apagados pelo cliente do Blob. */
export function isBlobUrl(publicPath: string): boolean {
  return /^https:\/\/[^\s]+\.public\.blob\.vercel-storage\.com\//i.test(publicPath);
}

/** Apaga o arquivo: no Blob quando o caminho é uma URL do Blob Store, senão no disco. */
export function removeUpload(publicPath: string | null | undefined): void {
  if (!publicPath) return;

  if (publicPath.startsWith("/uploads/")) {
    const storedName = path.basename(publicPath);
    if (!/^[a-zA-Z0-9._-]+$/.test(storedName)) return;
    try {
      fs.unlinkSync(path.join(UPLOAD_DIR, storedName));
    } catch {
      // Arquivo já removido: não impede a edição do cadastro.
    }
    return;
  }

  if (!isBlobUrl(publicPath)) return;
  const token = blobToken();
  if (!token) return;
  // Sem espera: a edição do cadastro não pode parar por causa da limpeza.
  void del(publicPath, { token }).catch(() => {});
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
