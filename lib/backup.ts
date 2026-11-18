import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { closeDbForRestore, dataDirectory, databaseFile, getDb } from "./db";

const FORMAT = "helpdesk-backup";
const VERSION = 1;

export interface BackupPayload {
  format: typeof FORMAT;
  version: number;
  createdAt: string;
  database: string;
  uploads: Record<string, string>;
  /** Quantidade de eventos no log geral no momento da exportação. */
  activityLogs?: number;
}

/** Fotografa banco + arquivos de upload em um único JSON portátil. */
export function createBackup(): BackupPayload {
  const db = getDb();
  // Garante que o arquivo .db contenha todas as transações que estão no WAL.
  db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  const uploadsDir = path.join(dataDirectory(), "uploads");
  const uploads: Record<string, string> = {};
  if (fs.existsSync(uploadsDir)) {
    for (const name of fs.readdirSync(uploadsDir)) {
      if (name.startsWith(".")) continue;
      const file = path.join(uploadsDir, name);
      if (!fs.statSync(file).isFile()) continue;
      uploads[name] = fs.readFileSync(file).toString("base64");
    }
  }

  const logCount = (db.prepare("SELECT COUNT(*) AS n FROM activity_logs").get() as {
    n: number;
  }).n;

  return {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    database: fs.readFileSync(databaseFile()).toString("base64"),
    uploads,
    activityLogs: logCount,
  };
}

function safeUploadName(name: string): boolean {
  return Boolean(name) && name === path.basename(name) && !name.startsWith(".");
}

/**
 * Restaura um backup gerado por `createBackup`. O banco novo é validado antes de
 * substituir o atual; em seguida a conexão global é fechada e reaberta na próxima
 * requisição. As sessões também voltam como estavam no arquivo.
 */
export function restoreBackup(payload: BackupPayload): { uploads: number } {
  if (payload?.format !== FORMAT || payload.version !== VERSION) {
    throw new Error("Este arquivo não é um backup válido do HelpDesk TI.");
  }
  if (typeof payload.database !== "string" || payload.database.length < 100) {
    throw new Error("O backup não contém um banco de dados válido.");
  }
  for (const name of Object.keys(payload.uploads ?? {})) {
    if (!safeUploadName(name)) throw new Error("O backup contém um nome de arquivo inválido.");
  }

  const dataDir = dataDirectory();
  fs.mkdirSync(dataDir, { recursive: true });
  const tempFile = path.join(dataDir, `.restore-${Date.now()}.db`);
  const previousFile = path.join(dataDir, `.restore-anterior.db`);
  const decoded = Buffer.from(payload.database, "base64");
  fs.writeFileSync(tempFile, decoded);

  try {
    const check = new DatabaseSync(tempFile);
    try {
      const integrity = check.prepare("PRAGMA integrity_check").get() as
        | { integrity_check: string }
        | undefined;
      if (integrity?.integrity_check !== "ok") throw new Error("O banco do backup está corrompido.");
      const users = check
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'")
        .get();
      if (!users) throw new Error("O backup não contém as tabelas do HelpDesk TI.");
      const logs = check
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'activity_logs'")
        .get();
      if (!logs) throw new Error("O backup não contém o histórico de logs do sistema.");
    } finally {
      check.close();
    }

    closeDbForRestore();
    fs.copyFileSync(databaseFile(), previousFile);
    for (const suffix of ["", "-wal", "-shm"]) {
      try {
        fs.rmSync(`${databaseFile()}${suffix}`, { force: true });
      } catch {
        // O arquivo pode não existir.
      }
    }
    fs.renameSync(tempFile, databaseFile());

    const uploadsDir = path.join(dataDir, "uploads");
    fs.mkdirSync(uploadsDir, { recursive: true });
    for (const name of fs.readdirSync(uploadsDir)) {
      if (!name.startsWith(".")) fs.rmSync(path.join(uploadsDir, name), { force: true });
    }
    let count = 0;
    for (const [name, value] of Object.entries(payload.uploads ?? {})) {
      fs.writeFileSync(path.join(uploadsDir, name), Buffer.from(value, "base64"));
      count += 1;
    }
    fs.rmSync(previousFile, { force: true });
    return { uploads: count };
  } catch (error) {
    // Tenta devolver o banco anterior; a próxima requisição reabre a conexão.
    try {
      closeDbForRestore();
      if (fs.existsSync(previousFile)) {
        fs.copyFileSync(previousFile, databaseFile());
        fs.rmSync(previousFile, { force: true });
      }
    } catch {
      // Mantém o erro original para o chamador.
    }
    fs.rmSync(tempFile, { force: true });
    throw error;
  }
}
