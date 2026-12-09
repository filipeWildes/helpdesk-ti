/**
 * Leitura dos anexos do módulo E-mail.
 *
 * A IA não recebe o arquivo binário: o servidor extrai o texto possível e envia
 * esse texto como contexto. Arquivos de texto são lidos direto; PDFs têm o texto
 * dos streams descomprimidos (FlateDecode). Imagens entram apenas como anexo no
 * envio do e-mail, sem conteúdo textual para a IA.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { UPLOAD_DIR } from "./uploads";

export interface AttachmentFile {
  fileName: string;
  storedName: string;
  mimeType: string;
  size: number;
}

const TEXT_EXTENSIONS = [".txt", ".csv", ".md", ".json", ".html", ".htm", ".xml", ".log", ".tsv"];

const MAX_CHARS_PER_FILE = 8_000;
const MAX_CHARS_TOTAL = 16_000;

function safeStoredName(name: string): string | null {
  return /^[a-zA-Z0-9._-]+$/.test(name) ? name : null;
}

/** Texto de um PDF simples: percorre os streams e recolhe os literais de texto. */
function pdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const collected: string[] = [];
  const streamPattern = /stream\r?\n([\s\S]*?)endstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamPattern.exec(raw))) {
    const body = Buffer.from(match[1], "latin1");
    let content = "";
    try {
      content = zlib.inflateSync(body).toString("latin1");
    } catch {
      content = body.toString("latin1");
    }
    if (!/(BT|Tj|TJ)/.test(content)) continue;

    for (const block of content.match(/BT[\s\S]*?ET/g) ?? []) {
      const literals = block.match(/\((?:\\.|[^\\()])*\)/g) ?? [];
      const line = literals
        .map((literal) =>
          literal
            .slice(1, -1)
            .replace(/\\([()\\])/g, "$1")
            .replace(/\\n/g, " ")
            .replace(/\\r/g, " ")
            .replace(/\\t/g, " "),
        )
        .join("");
      if (line.trim()) collected.push(line.trim());
    }
  }

  return collected.join("\n");
}

/**
 * Texto extraído de um anexo. Devolve string vazia quando o formato não tem
 * texto legível (imagem, por exemplo).
 */
export function attachmentText(attachment: AttachmentFile): string {
  const storedName = safeStoredName(attachment.storedName);
  if (!storedName) return "";
  const filePath = path.join(UPLOAD_DIR, storedName);
  if (!fs.existsSync(filePath)) return "";

  const extension = path.extname(storedName).toLowerCase();
  const isText =
    TEXT_EXTENSIONS.includes(extension) ||
    attachment.mimeType.startsWith("text/") ||
    attachment.mimeType === "application/json";

  try {
    const buffer = fs.readFileSync(filePath);
    if (buffer.length > 12 * 1024 * 1024) return "";
    const text = isText
      ? buffer.toString("utf8")
      : extension === ".pdf" || attachment.mimeType === "application/pdf"
        ? pdfText(buffer)
        : "";
    return text.replace(/\u0000/g, "").replace(/[ \t]{2,}/g, " ").trim().slice(0, MAX_CHARS_PER_FILE);
  } catch {
    return "";
  }
}

/** Contexto de todos os anexos, no formato enviado à IA. */
export function attachmentsContext(attachments: AttachmentFile[]): string {
  const parts: string[] = [];
  let total = 0;

  for (const attachment of attachments) {
    const text = attachmentText(attachment);
    const header = `Anexo: ${attachment.fileName} (${attachment.mimeType || "tipo desconhecido"}, ${Math.max(
      1,
      Math.round(attachment.size / 1024),
    )} KB)`;
    if (!text) {
      parts.push(`${header}\n(sem texto legível: use apenas o nome do arquivo como referência)`);
      continue;
    }
    const room = Math.max(0, Math.min(text.length, MAX_CHARS_TOTAL - total));
    if (!room) break;
    const slice = text.slice(0, room);
    total += slice.length;
    parts.push(`${header}\n<<<\n${slice}\n>>>`);
  }

  return parts.join("\n\n").slice(0, MAX_CHARS_TOTAL);
}
