import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { put } from "@vercel/blob";
import { blobToken } from "./db-connection";
import {
  dataDirectory,
  databaseOrigin,
  ensureSchemaVersion,
  getDb,
} from "./db";

const FORMAT = "helpdesk-backup";
const VERSION = 2;

/** Tabelas internas que não entram no arquivo (a versão é do sistema, não do backup). */
const SKIP_TABLES = new Set([
  "schema_version",
  "backup_uploads",
  "backup_upload_parts",
]);

/** Colunas que guardam o caminho de um arquivo enviado. */
const PATH_COLUMNS: Array<[string, string]> = [
  ["users", "photo_path"],
  ["equipment", "photo_path"],
  ["print_supplies", "photo_path"],
  ["ticket_attachments", "stored_name"],
  ["ticket_draft_attachments", "stored_name"],
  ["email_message_attachments", "stored_name"],
];

type Row = Record<string, unknown>;

export interface BackupPayload {
  format: string;
  version: number;
  createdAt: string;
  /** Formato 2: linhas de cada tabela. Formato 1 (antigo): o arquivo SQLite em base64. */
  tables?: Record<string, Row[]>;
  database?: string;
  uploads?: Record<string, string>;
  /** Quantidade de eventos no log geral no momento da exportação. */
  activityLogs?: number;
}

/** Nomes das tabelas do sistema no banco em uso. */
function tableNames(db: DatabaseSync): string[] {
  const rows = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as Array<{ name: string }>;
  return rows.map((row) => row.name).filter((name) => !SKIP_TABLES.has(name));
}

/** Copia as linhas sem os metadados que o cliente da nuvem anexa em cada leitura. */
function cleanRows(rows: Row[]): Row[] {
  return rows.map((row) => {
    const clean: Row = {};
    for (const [key, value] of Object.entries(row)) {
      if (key === "_metadata") continue;
      clean[key] = value;
    }
    return clean;
  });
}

function dumpTables(db: DatabaseSync, names: string[]): Record<string, Row[]> {
  const tables: Record<string, Row[]> = {};
  for (const name of names) {
    tables[name] = cleanRows(db.prepare(`SELECT * FROM "${name}"`).all() as Row[]);
  }
  return tables;
}

/** URLs do Blob citadas nas linhas: fotos e anexos que ficam fora do banco. */
function blobUrlsIn(tables: Record<string, Row[]>): string[] {
  const urls = new Set<string>();
  for (const rows of Object.values(tables)) {
    for (const row of rows) {
      for (const value of Object.values(row)) {
        if (typeof value !== "string" || !value.startsWith("https://")) continue;
        if (!value.includes(".blob.vercel-storage.com/")) continue;
        urls.add(value);
      }
    }
  }
  return [...urls];
}

/** Lê a pasta `data/uploads` e baixa os arquivos que estão no Blob. */
async function collectUploads(tables: Record<string, Row[]>): Promise<Record<string, string>> {
  const uploads: Record<string, string> = {};
  const uploadsDir = path.join(dataDirectory(), "uploads");
  if (fs.existsSync(uploadsDir)) {
    for (const name of fs.readdirSync(uploadsDir)) {
      if (name.startsWith(".")) continue;
      const file = path.join(uploadsDir, name);
      if (!fs.statSync(file).isFile()) continue;
      uploads[name] = fs.readFileSync(file).toString("base64");
    }
  }

  for (const url of blobUrlsIn(tables)) {
    let name = "";
    try {
      name = path.basename(new URL(url).pathname);
    } catch {
      continue;
    }
    if (!name || uploads[name]) continue;
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      uploads[name] = Buffer.from(await response.arrayBuffer()).toString("base64");
    } catch {
      // Arquivo fora do ar: o backup segue só com o banco.
    }
  }
  return uploads;
}

/**
 * Fotografa as tabelas do banco e, quando pedido, os arquivos enviados em um único JSON
 * portátil. Na Vercel o envio de um arquivo grande é recusado antes de chegar ao sistema
 * (limite de 4,5 MB por requisição), por isso a tela permite exportar só o banco.
 */
export async function createBackup(
  options: { includeFiles?: boolean } = {},
): Promise<BackupPayload> {
  const db = getDb();
  if (databaseOrigin() === "local") {
    // Garante que o arquivo .db contenha todas as transações que estão no WAL.
    try {
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    } catch {
      // Banco na nuvem: não há arquivo nem WAL local.
    }
  }

  const tables = dumpTables(db, tableNames(db));
  const uploads = options.includeFiles === false ? {} : await collectUploads(tables);

  return {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    tables,
    uploads,
    activityLogs: tables.activity_logs?.length ?? 0,
  };
}

function safeUploadName(name: string): boolean {
  return Boolean(name) && name === path.basename(name) && !name.startsWith(".");
}

/** Formato antigo: abre o arquivo SQLite do backup e lê as tabelas dele. */
function readTablesFromFile(database: string): Record<string, Row[]> {
  const tempFile = path.join(os.tmpdir(), `helpdesk-restore-${Date.now()}.db`);
  fs.writeFileSync(tempFile, Buffer.from(database, "base64"));
  const check = new DatabaseSync(tempFile);
  try {
    const integrity = check.prepare("PRAGMA integrity_check").get() as
      | { integrity_check: string }
      | undefined;
    if (integrity?.integrity_check !== "ok") throw new Error("O banco do backup está corrompido.");
    if (!check.prepare("SELECT 1 FROM users LIMIT 1").get() || !check.prepare("SELECT 1 FROM activity_logs LIMIT 1").get()) {
      throw new Error("O backup não contém as tabelas do HelpDesk TI.");
    }
    const names = (
      check
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
        .all() as Array<{ name: string }>
    )
      .map((row) => row.name)
      .filter((name) => !SKIP_TABLES.has(name));
    return dumpTables(check, names);
  } finally {
    check.close();
    fs.rmSync(tempFile, { force: true });
  }
}

function insertRows(db: DatabaseSync, table: string, rows: Row[]) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]);
  if (!columns.length) return;
  const statement = db.prepare(
    `INSERT INTO "${table}" (${columns.map((column) => `"${column}"`).join(", ")})
     VALUES (${columns.map(() => "?").join(", ")})`,
  );
  for (const row of rows) {
    const values = columns.map((column) => {
      const value = row[column];
      if (value === undefined || value === null) return null;
      if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") {
        return value;
      }
      if (value instanceof Uint8Array) return value;
      return JSON.stringify(value);
    });
    statement.run(...values);
  }
}

/** Devolve o caminho público final de cada arquivo: URL do Blob ou `/uploads/<nome>`. */
async function restoreFiles(uploads: Record<string, string>): Promise<Map<string, string>> {
  const restored = new Map<string, string>();
  const entries = Object.entries(uploads);
  if (!entries.length) return restored;

  const token = blobToken();
  if (token) {
    for (const [name, value] of entries) {
      if (!safeUploadName(name)) throw new Error("O backup contém um nome de arquivo inválido.");
      const { url } = await put(`helpdesk/${name}`, Buffer.from(value, "base64"), {
        access: "public",
        token,
        addRandomSuffix: false,
      });
      restored.set(name, url);
    }
    return restored;
  }

  if (process.env.VERCEL) return restored;

  const uploadsDir = path.join(dataDirectory(), "uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });
  for (const name of fs.readdirSync(uploadsDir)) {
    if (!name.startsWith(".")) fs.rmSync(path.join(uploadsDir, name), { force: true });
  }
  for (const [name, value] of entries) {
    if (!safeUploadName(name)) throw new Error("O backup contém um nome de arquivo inválido.");
    fs.writeFileSync(path.join(uploadsDir, name), Buffer.from(value, "base64"));
    restored.set(name, `/uploads/${name}`);
  }
  return restored;
}

/** Troca os caminhos antigos pelos novos depois de regravar os arquivos. */
function rewriteFilePaths(db: DatabaseSync, files: Map<string, string>) {
  for (const [name, publicPath] of files) {
    for (const [table, column] of PATH_COLUMNS) {
      try {
        db.prepare(
          `UPDATE "${table}" SET "${column}" = ?
            WHERE "${column}" <> '' AND "${column}" LIKE ?`,
        ).run(publicPath, `%${name}`);
      } catch {
        // Tabela ou coluna fora desta versão do schema.
      }
    }
  }
}

/**
 * Restaura um backup gerado por `createBackup`: apaga as linhas atuais e regrava as
 * do arquivo, dentro de uma transação. Funciona igual no banco em arquivo e no Turso —
 * por isso não troca arquivo nenhum, copia as linhas.
 */
export async function restoreBackup(payload: BackupPayload): Promise<{ uploads: number }> {
  if (payload?.format !== FORMAT || ![1, VERSION].includes(Number(payload.version))) {
    throw new Error("Este arquivo não é um backup válido do HelpDesk TI.");
  }

  let tables = payload.tables;
  if (!tables) {
    if (typeof payload.database !== "string" || payload.database.length < 100) {
      throw new Error("O backup não contém um banco de dados válido.");
    }
    tables = readTablesFromFile(payload.database);
  }
  if (!tables.users?.length) throw new Error("O backup não contém usuários do HelpDesk TI.");
  if (!tables.activity_logs) throw new Error("O backup não contém o histórico de logs do sistema.");

  const db = getDb();
  const existing = tableNames(db);

  try {
    db.exec("PRAGMA foreign_keys = OFF");
  } catch {
    // O banco na nuvem pode recusar o PRAGMA.
  }

  try {
    db.exec("BEGIN");
    // O Turso não deixa desligar as chaves estrangeiras, mas deixa adiá-las para o fim
    // da transação: assim dá para limpar e regravar todas as tabelas sem ordem.
    try {
      db.exec("PRAGMA defer_foreign_keys = ON");
    } catch {
      // Banco local já roda com as chaves desligadas acima.
    }
    for (const name of existing) db.exec(`DELETE FROM "${name}"`);
    for (const [name, rows] of Object.entries(tables)) {
      if (SKIP_TABLES.has(name) || !existing.includes(name)) continue;
      insertRows(db, name, rows);
    }
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Sem transação aberta: mantém o erro original.
    }
    throw error;
  } finally {
    try {
      db.exec("PRAGMA foreign_keys = ON");
    } catch {
      // O banco na nuvem pode recusar o PRAGMA.
    }
  }

  const files = await restoreFiles(payload.uploads ?? {});
  rewriteFilePaths(db, files);
  ensureSchemaVersion(db);
  return { uploads: files.size };
}
