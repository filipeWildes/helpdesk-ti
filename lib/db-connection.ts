/**
 * Conexão com o banco na nuvem (Turso) e com o Vercel Blob.
 *
 * A URL e o token do Turso NÃO ficam no banco: o sistema precisa do banco para ler as
 * configurações, então essas duas credenciais são a origem da conexão. A ordem é:
 *   1. variáveis de ambiente (`TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`), que a Vercel
 *      injeta no projeto;
 *   2. o arquivo `data/db-connection.json`, salvo pela tela Banco de dados, para rodar
 *      e testar na máquina local antes de publicar.
 *
 * Enquanto a camada de dados não for migrada para o cliente assíncrono, o banco em uso
 * continua o SQLite local (`data/helpdesk.db`); este módulo prepara e testa a conexão.
 */

import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.HELPDESK_DATA_DIR ?? path.join(process.cwd(), "data");
const CONFIG_FILE = path.join(DATA_DIR, "db-connection.json");

export interface ConnectionConfig {
  url: string;
  token: string;
  blobToken: string;
  blobUrl: string;
  blobStoreId: string;
}

export type ConnectionSource = "ambiente" | "arquivo" | "nenhuma";

function readFileConfig(): Partial<ConnectionConfig> {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const data = parsed as Record<string, unknown>;
    const text = (value: unknown) =>
      typeof value === "string" ? value.trim() : "";
    return {
      url: text(data.url),
      token: text(data.token),
      blobToken: text(data.blobToken),
      blobUrl: text(data.blobUrl),
      blobStoreId: text(data.blobStoreId),
    };
  } catch {
    return {};
  }
}

/** URL do Turso em uso: o ambiente vence o arquivo salvo pela tela. */
export function tursoUrl(): string {
  return (process.env.TURSO_DATABASE_URL ?? "").trim() || readFileConfig().url || "";
}

/** Token do Turso em uso: o ambiente vence o arquivo salvo pela tela. */
export function tursoToken(): string {
  return (process.env.TURSO_AUTH_TOKEN ?? "").trim() || readFileConfig().token || "";
}

/** Token do Vercel Blob: o ambiente vence o arquivo salvo pela tela. */
export function blobToken(): string {
  return (process.env.BLOB_READ_WRITE_TOKEN ?? "").trim() || readFileConfig().blobToken || "";
}

/**
 * Endereço público do Blob Store, o que aparece antes de cada arquivo. Não serve para
 * enviar arquivo: o envio usa o token de gravação. Serve para conferir e montar links.
 */
export function blobStoreUrl(): string {
  return (process.env.BLOB_STORE_URL ?? "").trim() || readFileConfig().blobUrl || "";
}

/** Identificador do Blob Store na Vercel (`store_…`). Não é segredo e não envia arquivo. */
export function blobStoreId(): string {
  return readFileConfig().blobStoreId || "";
}

/** De onde veio cada credencial, para a tela explicar o que está valendo. */
export function connectionSource(): {
  url: ConnectionSource;
  token: ConnectionSource;
  blob: ConnectionSource;
  blobUrl: ConnectionSource;
} {
  const file = readFileConfig();
  const from = (envValue: string | undefined, stored: string | undefined): ConnectionSource => {
    if ((envValue ?? "").trim()) return "ambiente";
    if ((stored ?? "").trim()) return "arquivo";
    return "nenhuma";
  };
  return {
    url: from(process.env.TURSO_DATABASE_URL, file.url),
    token: from(process.env.TURSO_AUTH_TOKEN, file.token),
    blob: from(process.env.BLOB_READ_WRITE_TOKEN, file.blobToken),
    blobUrl: from(process.env.BLOB_STORE_URL, file.blobUrl),
  };
}

/** Mostra só o começo da chave, como nas chaves de API da tela de I.A. */
export function maskSecret(value: string): string {
  const text = value.trim();
  if (!text) return "";
  return text.length > 8 ? `${text.slice(0, 4)}…${text.slice(-4)}` : "••••";
}

/** Endereço do banco sem o token: `libsql://nome-usuario.turso.io`. */
export function displayUrl(value: string): string {
  const text = value.trim();
  if (!text) return "";
  return text.length > 60 ? `${text.slice(0, 44)}…${text.slice(-8)}` : text;
}

/** Grava só o que veio preenchido; campo vazio mantém o valor atual do arquivo. */
export function saveConnection(input: Partial<ConnectionConfig>): void {
  const current = readFileConfig();
  const next: ConnectionConfig = {
    url: (input.url ?? "").trim() || current.url || "",
    token: (input.token ?? "").trim() || current.token || "",
    blobToken: (input.blobToken ?? "").trim() || current.blobToken || "",
    blobUrl: (input.blobUrl ?? "").trim() || current.blobUrl || "",
    blobStoreId: (input.blobStoreId ?? "").trim() || current.blobStoreId || "",
  };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
}

/** Apaga o arquivo salvo pela tela (as variáveis de ambiente continuam valendo). */
export function clearConnection(): void {
  try {
    fs.unlinkSync(CONFIG_FILE);
  } catch {
    // Arquivo já removido: nada a fazer.
  }
}

export interface ConnectionTest {
  ok: boolean;
  message: string;
  ms: number;
  schemaVersion?: number;
  files?: number;
}

/**
 * Abre uma conexão de teste com o Turso e lê a versão do schema. Devolve a mensagem
 * pronta para a tela; nunca inclui o token.
 */
export async function testTursoConnection(url: string, token: string): Promise<ConnectionTest> {
  const started = Date.now();
  const target = url.trim();
  const secret = token.trim();
  if (!target) {
    return { ok: false, message: "Informe a URL do banco (libsql://…).", ms: 0 };
  }
  if (!secret) {
    return { ok: false, message: "Informe o token do Turso.", ms: 0 };
  }

  try {
    const { createClient } = await import("@libsql/client");
    const client = createClient({ url: target, authToken: secret });
    const version = await client.execute("PRAGMA user_version");
    let schemaVersion = Number(
      (version.rows[0] as unknown as Record<string, unknown> | undefined)?.user_version ?? 0,
    );
    try {
      // O Turso não deixa gravar o PRAGMA: a versão atual fica nesta tabela.
      const saved = await client.execute("SELECT version FROM schema_version WHERE id = 1");
      schemaVersion = Math.max(
        schemaVersion,
        Number((saved.rows[0] as unknown as Record<string, unknown> | undefined)?.version ?? 0),
      );
    } catch {
      // Tabela ainda não criada: vale o PRAGMA.
    }
    let files = 0;
    try {
      const users = await client.execute("SELECT COUNT(*) AS total FROM users");
      files = Number(
        (users.rows[0] as unknown as Record<string, unknown> | undefined)?.total ?? 0,
      );
    } catch {
      // Banco criado agora, ainda sem as tabelas do sistema.
    }
    client.close();
    return {
      ok: true,
      message:
        schemaVersion > 0
          ? `Conexão feita. Schema na versão ${schemaVersion}, ${files} usuário(s) no banco.`
          : "Conexão feita. O banco ainda não tem as tabelas do sistema.",
      ms: Date.now() - started,
      schemaVersion,
      files,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `Não foi possível conectar: ${detail.slice(0, 180)}`,
      ms: Date.now() - started,
    };
  }
}

/**
 * Cria as tabelas no banco vazio? Não: a migração do schema roda pelo sistema quando
 * a camada de dados passar a usar o Turso. Aqui só se confere o que já existe.
 */
export function tursoConfigured(): boolean {
  return Boolean(tursoUrl() && tursoToken());
}
