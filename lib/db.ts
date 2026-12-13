import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import LibsqlDatabase from "libsql";
import { seedAllUserLayouts } from "./ui-defaults";

const DATA_DIR = process.env.HELPDESK_DATA_DIR ?? path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "helpdesk.db");

/**
 * Versão do schema. Toda mudança estrutural deve entrar em `upgradeToV2` como um novo
 * passo condicionado à versão (`if (version < 3) ...`) e incrementar esta constante.
 * O controle fica no `PRAGMA user_version`, gravado dentro da mesma transação da migração.
 */
const SCHEMA_VERSION = 56;

type GlobalWithDb = typeof globalThis & { __helpdeskDb?: DatabaseSync };
const globalRef = globalThis as GlobalWithDb;

/**
 * Banco na nuvem ligado? Só as variáveis de ambiente valem aqui: na Vercel elas vêm do
 * painel do projeto (integração do Turso). O arquivo `data/db-connection.json` guarda as
 * credenciais da tela Banco de dados e continua servindo só para a máquina local, que
 * segue no SQLite em arquivo.
 */
function remoteConfig(): { url: string; token: string } | null {
  const url = (process.env.TURSO_DATABASE_URL ?? "").trim();
  const token = (process.env.TURSO_AUTH_TOKEN ?? "").trim();
  return url && token ? { url, token } : null;
}

/** Origem do banco em uso, para a tela Banco de dados. */
export function databaseOrigin(): "turso" | "local" {
  return remoteConfig() ? "turso" : "local";
}

/** Abre (uma única vez por processo) o banco e garante schema + dados iniciais. */
export function getDb(): DatabaseSync {
  if (globalRef.__helpdeskDb) return globalRef.__helpdeskDb;

  const remote = remoteConfig();
  if (!remote && process.env.VERCEL) {
    throw new Error(
      "Banco na nuvem não configurado. Defina TURSO_DATABASE_URL e TURSO_AUTH_TOKEN no projeto da Vercel.",
    );
  }

  globalRef.__helpdeskDb = remote ? openRemoteDatabase(remote) : openLocalDatabase();
  return globalRef.__helpdeskDb;
}

/** Banco em arquivo, na máquina local. */
function openLocalDatabase(): DatabaseSync {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_FILE);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA synchronous = NORMAL");
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("PRAGMA foreign_keys = ON");
  prepareSchema(db);
  return db;
}

/**
 * Banco na nuvem (Turso). O cliente `libsql` tem a mesma API síncrona do `node:sqlite`
 * (`prepare`, `get`, `all`, `run`, `exec`), então o resto do sistema não muda. A Vercel
 * não guarda arquivo, por isso o banco precisa estar no Turso para o site funcionar.
 */
function openRemoteDatabase(config: { url: string; token: string }): DatabaseSync {
  // O tipo do pacote não declara `authToken`, mas o cliente o usa para o Turso.
  const options = { authToken: config.token } as unknown as ConstructorParameters<
    typeof LibsqlDatabase
  >[1];
  const client = new LibsqlDatabase(config.url, options);
  const db = client as unknown as DatabaseSync;
  db.exec("PRAGMA foreign_keys = ON");
  prepareSchema(db);
  return db;
}

function prepareSchema(db: DatabaseSync) {
  migrate(db);
  seed(db);
  // Padrões de colunas, painéis e dashboard para os usuários existentes (uma vez por versão).
  seedAllUserLayouts(db);
}

/** Fecha a conexão global para permitir substituir o arquivo do banco numa restauração. */
export function closeDbForRestore(): void {
  if (!globalRef.__helpdeskDb) return;
  globalRef.__helpdeskDb.close();
  globalRef.__helpdeskDb = undefined;
}

export function databaseFile(): string {
  return DB_FILE;
}

export function dataDirectory(): string {
  return DATA_DIR;
}

/* ------------------------------------------------------------------ *
 * Migrações
 * ------------------------------------------------------------------ */

/**
 * Versão do schema em uso. O `PRAGMA user_version` vale no arquivo local, mas o Turso
 * recusa gravar esse PRAGMA (“SQL not allowed statement”); por isso a versão também
 * fica na tabela `schema_version`. Vale a maior das duas.
 */
export function schemaVersion(db?: DatabaseSync): number {
  const target = db ?? getDb();
  let pragma = 0;
  try {
    const row = target.prepare("PRAGMA user_version").get() as { user_version?: number };
    pragma = Number(row?.user_version ?? 0);
  } catch {
    // Banco na nuvem: a leitura do PRAGMA pode ser recusada.
  }
  let table = 0;
  try {
    const row = target.prepare("SELECT version FROM schema_version WHERE id = 1").get() as
      | { version?: number }
      | undefined;
    table = Number(row?.version ?? 0);
  } catch {
    // Tabela ainda não criada (primeira migração).
  }
  return Math.max(pragma, table);
}

/** Regrava a versão atual do sistema (usado depois de restaurar um backup). */
export function ensureSchemaVersion(db?: DatabaseSync) {
  markSchemaVersion(db ?? getDb(), SCHEMA_VERSION);
}

/** Grava a versão nas duas formas; o PRAGMA só falha no banco na nuvem. */
function markSchemaVersion(db: DatabaseSync, version: number) {
  try {
    db.exec(`PRAGMA user_version = ${version}`);
  } catch {
    // Turso não aceita gravar o PRAGMA: a tabela abaixo guarda a versão.
  }
  db.exec(
    `CREATE TABLE IF NOT EXISTS schema_version (
       id INTEGER PRIMARY KEY CHECK (id = 1),
       version INTEGER NOT NULL
     )`,
  );
  db.prepare(
    `INSERT INTO schema_version (id, version) VALUES (1, ?)
     ON CONFLICT(id) DO UPDATE SET version = excluded.version`,
  ).run(version);
}

function migrate(db: DatabaseSync) {
  const version = schemaVersion(db);
  if (version >= SCHEMA_VERSION) return;

  // Reconstruções de tabela exigem FKs desligadas; a verificação é refeita no fim.
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    db.exec("BEGIN");
    if (version < 2) upgradeToV2(db);
    if (version < 3) upgradeToV3(db);
    if (version < 4) upgradeToV4(db);
    if (version < 5) upgradeToV5(db);
    if (version < 6) upgradeToV6(db);
    if (version < 7) upgradeToV7(db);
    if (version < 8) upgradeToV8(db);
    if (version < 9) upgradeToV9(db);
    if (version < 10) upgradeToV10(db);
    if (version < 11) upgradeToV11(db);
    if (version < 12) upgradeToV12(db);
    if (version < 13) upgradeToV13(db);
    if (version < 14) upgradeToV14(db);
    if (version < 15) upgradeToV15(db);
    if (version < 16) upgradeToV16(db);
    if (version < 17) upgradeToV17(db);
    if (version < 18) upgradeToV18(db);
    if (version < 19) upgradeToV19(db);
    if (version < 20) upgradeToV20(db);
    if (version < 21) upgradeToV21(db);
    if (version < 22) upgradeToV22(db);
    if (version < 23) upgradeToV23(db);
    if (version < 24) upgradeToV24(db);
    if (version < 25) upgradeToV25(db);
    if (version < 26) upgradeToV26(db);
    if (version < 27) upgradeToV27(db);
    if (version < 28) upgradeToV28(db);
    if (version < 29) upgradeToV29(db);
    if (version < 30) upgradeToV30(db);
    if (version < 31) upgradeToV31(db);
    if (version < 32) upgradeToV32(db);
    if (version < 33) upgradeToV33(db);
    if (version < 34) upgradeToV34(db);
    if (version < 35) upgradeToV35(db);
    if (version < 36) upgradeToV36(db);
    if (version < 37) upgradeToV37(db);
    if (version < 38) upgradeToV38(db);
    if (version < 39) upgradeToV39(db);
    if (version < 40) upgradeToV40(db);
    if (version < 41) upgradeToV41(db);
    if (version < 42) upgradeToV42(db);
    if (version < 43) upgradeToV43(db);
    if (version < 44) upgradeToV44(db);
    if (version < 45) upgradeToV45(db);
    if (version < 46) upgradeToV46(db);
    if (version < 47) upgradeToV47(db);
    if (version < 48) upgradeToV48(db);
    if (version < 49) upgradeToV49(db);
    if (version < 50) upgradeToV50(db);
    if (version < 51) upgradeToV51(db);
    if (version < 52) upgradeToV52(db);
    if (version < 53) upgradeToV53(db);
    if (version < 54) upgradeToV54(db);
    if (version < 55) upgradeToV55(db);
    if (version < 56) upgradeToV56(db);
    markSchemaVersion(db, SCHEMA_VERSION);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }

  let violations: unknown[] = [];
  try {
    violations = db.prepare("PRAGMA foreign_key_check").all();
  } catch {
    // Banco na nuvem pode recusar a verificação; a migração já foi confirmada.
  }
  if (violations.length > 0) {
    throw new Error(
      `Migração concluída com ${violations.length} violação(ões) de chave estrangeira.`,
    );
  }
}

/**
 * v2 — schema normalizado:
 * - CHECK em todos os enumérios (status, papel, tipo, largura, canal/prioridade);
 * - FKs explícitas com ON DELETE/UPDATE e FKs compostas para canal e prioridade;
 * - opções de campos personalizados em `form_field_options` (antes texto multilinha);
 * - layout do painel em `dashboard_widgets` (antes JSON em `dashboard_prefs`);
 * - remoção da coluna legada `users.department`;
 * - índices para todas as FKs e para as consultas de listagem/relatório.
 */
function upgradeToV2(db: DatabaseSync) {
  const legacy = tableExists(db, "users");

  if (!legacy) {
    createSchema(db);
    return;
  }

  // 1. Corrige dados legados antes de aplicar as constraints.
  if (columnExists(db, "users", "department")) migrateDepartmentsToSectors(db);
  if (columnExists(db, "users", "login")) backfillLogins(db);
  normalizeLegacyData(db);

  // 2. Lê o que será redistribuído para tabelas filhas.
  const fieldOptions = readLegacyFieldOptions(db);
  const dashboard = readLegacyDashboardPrefs(db);

  // 3. Reconstrói as tabelas com a estrutura final.
  rebuildUsers(db);
  rebuildFormOptions(db);
  rebuildEquipment(db);
  rebuildTickets(db);
  rebuildFormFields(db);
  rebuildTicketMessages(db);
  rebuildTicketEvents(db);
  rebuildSessions(db);
  rebuildTeams(db);
  rebuildSectors(db);
  rebuildCategories(db);

  db.exec("DROP TABLE IF EXISTS dashboard_prefs");

  // 4. Cria o que é novo e distribui os dados lidos no passo 2.
  createSchema(db);

  const insertOption = db.prepare(
    "INSERT OR IGNORE INTO form_field_options (field_id, position, value) VALUES (?, ?, ?)",
  );
  for (const item of fieldOptions) {
    item.values.forEach((value, index) => insertOption.run(item.fieldId, index + 1, value));
  }

  const insertWidget = db.prepare(
    "INSERT OR REPLACE INTO dashboard_widgets (user_id, widget_key, position, visible) VALUES (?, ?, ?, ?)",
  );
  for (const entry of dashboard) {
    entry.layout.forEach((item, index) => {
      if (typeof item?.key !== "string" || !item.key) return;
      insertWidget.run(entry.userId, item.key, index + 1, item.visible === false ? 0 : 1);
    });
  }

  ensurePrimaryAdmin(db);
}

/**
 * v3 — abertura de chamado sem "mensagem inicial" (a descrição já cumpre esse papel),
 * descrição no fim do formulário por padrão e preferências de colunas da lista de chamados.
 */
function upgradeToV3(db: DatabaseSync) {
  createSchema(db);
  if (!tableExists(db, "form_fields")) return;

  db.prepare("DELETE FROM form_fields WHERE field_key = 'initial_message'").run();

  const description = db
    .prepare("SELECT id, position FROM form_fields WHERE field_key = 'description'")
    .get() as { id: number; position: number } | undefined;
  const last = db.prepare("SELECT COALESCE(MAX(position), 0) AS position FROM form_fields").get() as {
    position: number;
  };

  // Só reposiciona quando a ordem ainda é a padrão antiga (Descrição logo após Assunto).
  if (description && description.position === 1 && description.position < last.position) {
    db.prepare("UPDATE form_fields SET position = ? WHERE id = ?").run(
      last.position + 1,
      description.id,
    );
  }
}

/**
 * v4 — controle de insumos de impressão: parque de impressoras, catálogo de insumos
 * (toner, tinta, etiquetas e ribbon) e livro de movimentações de estoque.
 */
function upgradeToV4(db: DatabaseSync) {
  // Bancos novos não têm mais a tabela legada: o parque é criado na v7 já em `equipment`.
  if (!tableExists(db, "printers")) return;

  // Novas instalações começam sem impressoras cadastradas; a equipe inclui o parque.
}

/**
 * v5 — formulários personalizáveis também para equipamentos e insumos de impressão,
 * papel A4/resma no catálogo de insumos e escopo nos campos do formulário.
 */
function upgradeToV5(db: DatabaseSync) {
  // Campos ganham escopo: os existentes são do formulário de chamado.
  if (tableExists(db, "form_fields") && !columnExists(db, "form_fields", "scope")) {
    rebuild(
      db,
      "form_fields",
      [
        ["id", "id"],
        ["scope", "'chamado'"],
        ["field_key", "field_key"],
        ["label", "label"],
        ["field_type", "field_type"],
        ["placeholder", "COALESCE(placeholder, '')"],
        ["required", "COALESCE(required, 0)"],
        ["width", "width"],
        ["position", "COALESCE(position, 0)"],
        ["visible", "COALESCE(visible, 1)"],
        ["system", "COALESCE(system, 0)"],
        ["created_at", "created_at"],
      ],
      formFieldsDdl,
    );
  }

  // O catálogo de insumos passa a aceitar papel A4 e a unidade resma.
  if (tableExists(db, "print_supplies")) {
    rebuild(
      db,
      "print_supplies",
      [
        ["id", "id"],
        ["name", "trim(name)"],
        ["category", "category"],
        ["unit", "unit"],
        ["min_stock", "COALESCE(min_stock, 0)"],
        ["notes", "COALESCE(notes, '')"],
        ["created_at", "created_at"],
      ],
      printSuppliesDdl,
    );
  }

  // Depois das reconstruções: cria as tabelas de respostas, índices e demais estruturas.
  createSchema(db);

  seedScopedFormFields(db, "equipamento", [
    ["name", "Nome do equipamento", "text", "Ex.: Notebook Dell do Financeiro", true, "full"],
    ["type", "Tipo", "select", "", true, "half"],
    ["status", "Situação", "select", "", true, "half"],
    ["asset_tag", "Patrimônio", "text", "PAT-0123", false, "half"],
    ["serial", "Número de série", "text", "", false, "half"],
    ["brand", "Marca", "text", "", false, "half"],
    ["model", "Modelo", "text", "", false, "half"],
    ["location", "Localização", "text", "Sala 302 · 3º andar", false, "half"],
    ["user_id", "Responsável", "select", "", false, "half"],
    ["notes", "Observações", "textarea", "", false, "full"],
  ]);

  seedScopedFormFields(db, "insumo", [
    ["name", "Nome do insumo", "text", "Ex.: Toner HP 85A", true, "full"],
    ["category", "Categoria", "select", "", true, "half"],
    ["unit", "Unidade", "select", "", true, "half"],
    ["min_stock", "Estoque mínimo", "number", "", false, "half"],
    ["notes", "Observações", "textarea", "", false, "full"],
  ]);
}

/** Campos iniciais de um formulário personalizável, criados uma única vez por escopo. */
function seedScopedFormFields(
  db: DatabaseSync,
  scope: "equipamento" | "impressora" | "insumo",
  fields: Array<[string, string, string, string, boolean, "full" | "half"]>,
) {
  const total = db
    .prepare("SELECT COUNT(*) AS total FROM form_fields WHERE scope = ?")
    .get(scope) as { total: number };
  if (total.total > 0) return;

  const now = iso(new Date());
  const insert = db.prepare(
    `INSERT INTO form_fields (scope, field_key, label, field_type, placeholder, required, width, position, visible, system, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
  );
  fields.forEach(([key, label, type, placeholder, required, width], index) => {
    insert.run(scope, key, label, type, placeholder, required ? 1 : 0, width, index, now);
  });
}

/* ------------------------------------------------------------------ *
 * DDL
 * ------------------------------------------------------------------ */

const createdAt = "TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))";

function createSchema(db: DatabaseSync) {
  db.exec(`
    -- Cidades e filiais: o administrador cadastra a cidade e, dentro dela, as filiais.
    -- Cada filial pode ter um técnico responsável, que recebe os chamados dela.
    CREATE TABLE IF NOT EXISTS cities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      state TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES cities(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      name TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) >= 2),
      technician_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      notes TEXT NOT NULL DEFAULT '',
      created_at ${createdAt},
      UNIQUE (city_id, name)
    );

    -- Técnicos responsáveis por filial. O primeiro da lista é o branches.technician_id,
    -- usado na atribuição automática; os demais ficam como responsáveis adicionais.
    CREATE TABLE IF NOT EXISTS branch_technicians (
      branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE ON UPDATE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      position INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (branch_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_branch_technicians_user ON branch_technicians(user_id);

    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      description TEXT NOT NULL DEFAULT '',
      response_minutes INTEGER NOT NULL DEFAULT 60 CHECK (response_minutes > 0),
      resolution_minutes INTEGER NOT NULL DEFAULT 480 CHECK (resolution_minutes > 0),
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS sectors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      notes TEXT NOT NULL DEFAULT '',
      branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE,
      created_at ${createdAt}
    );

    -- Filiais do setor. A primeira escolhida continua sendo sectors.branch_id.
    CREATE TABLE IF NOT EXISTS sector_branches (
      sector_id INTEGER NOT NULL REFERENCES sectors(id) ON DELETE CASCADE ON UPDATE CASCADE,
      branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE ON UPDATE CASCADE,
      PRIMARY KEY (sector_id, branch_id)
    );

    CREATE INDEX IF NOT EXISTS idx_sector_branches_branch ON sector_branches(branch_id);

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
      login TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(login)) >= 3),
      email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (instr(email, '@') > 1),
      sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL ON UPDATE CASCADE,
      branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'solicitante'
        CHECK (role IN ('admin', 'agente', 'solicitante')),
      is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL ON UPDATE CASCADE,
      photo_path TEXT NOT NULL DEFAULT '',
      dashboard_mode TEXT NOT NULL DEFAULT 'ambos'
        CHECK (dashboard_mode IN ('resumo', 'dashboard', 'ambos')),
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at ${createdAt},
      CHECK (is_primary = 0 OR role = 'admin')
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL ON UPDATE CASCADE
    );

    CREATE TABLE IF NOT EXISTS form_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL CHECK (kind IN ('canal', 'prioridade')),
      slug TEXT NOT NULL CHECK (length(trim(slug)) > 0),
      name TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) >= 1),
      factor REAL NOT NULL DEFAULT 1 CHECK (factor > 0),
      created_at ${createdAt},
      UNIQUE (kind, slug),
      UNIQUE (kind, name)
    );

    ${equipmentDdl("equipment")};

    -- Prioridade e canal são códigos naturais (slug), mas validados por FK composta:
    -- a coluna *_kind fixa o tipo, então o banco recusa valores fora do cadastro.
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject TEXT NOT NULL CHECK (length(trim(subject)) >= 5),
      description TEXT NOT NULL CHECK (length(trim(description)) >= 10),
      status TEXT NOT NULL DEFAULT 'aberto'
        CHECK (status IN ('aberto', 'em_andamento', 'aguardando', 'resolvido', 'excluido', 'cancelado')),
      priority TEXT NOT NULL DEFAULT 'media' CHECK (length(trim(priority)) > 0),
      priority_kind TEXT NOT NULL DEFAULT 'prioridade' CHECK (priority_kind = 'prioridade'),
      channel TEXT NOT NULL DEFAULT 'portal' CHECK (length(trim(channel)) > 0),
      channel_kind TEXT NOT NULL DEFAULT 'canal' CHECK (channel_kind = 'canal'),
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL ON UPDATE CASCADE,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL ON UPDATE CASCADE,
      equipment_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL ON UPDATE CASCADE,
      sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL ON UPDATE CASCADE,
      branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE,
      created_at ${createdAt},
      updated_at ${createdAt},
      first_response_at TEXT,
      resolved_at TEXT,
      closed_at TEXT,
      due_response_at TEXT,
      due_resolution_at TEXT,
      -- Status que o chamado tinha antes de ficar aguardando o solicitante.
      status_before_waiting TEXT,
      -- Exclusão feita pelo solicitante: o chamado sai da visão dele, mas continua
      -- no banco para a equipe, fechado e marcado.
      deleted_by_requester INTEGER NOT NULL DEFAULT 0
        CHECK (deleted_by_requester IN (0, 1)),
      deleted_at TEXT,
      -- Usuário que excluiu o chamado (dono da caixa de excluídos).
      deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      -- Hostname (ou IP, quando o nome não é informado) da máquina de origem.
      requester_host TEXT NOT NULL DEFAULT '',
      CHECK (closed_at IS NULL OR resolved_at IS NOT NULL),
      FOREIGN KEY (priority_kind, priority)
        REFERENCES form_options(kind, slug) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (channel_kind, channel)
        REFERENCES form_options(kind, slug) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      body TEXT NOT NULL CHECK (length(trim(body)) > 0),
      internal INTEGER NOT NULL DEFAULT 0 CHECK (internal IN (0, 1)),
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS ticket_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      kind TEXT NOT NULL
        CHECK (kind IN ('criado', 'alteracao', 'atribuicao', 'resposta', 'nota_interna')),
      detail TEXT NOT NULL DEFAULT '',
      created_at ${createdAt}
    );

    -- Prints, documentos e vídeos enviados na abertura ou no andamento do chamado.
    CREATE TABLE IF NOT EXISTS ticket_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      file_name TEXT NOT NULL CHECK (length(trim(file_name)) > 0),
      stored_name TEXT NOT NULL UNIQUE CHECK (length(trim(stored_name)) > 0),
      mime_type TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0 CHECK (size >= 0),
      created_at ${createdAt}
    );

    -- Rascunhos de abertura: o chamado só entra na fila depois que o solicitante
    -- confirma na tela de revisão.
    CREATE TABLE IF NOT EXISTS ticket_drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      payload TEXT NOT NULL,
      -- 1 = rascunho salvo de propósito pelo usuário (aparece na lista de rascunhos);
      -- 0 = rascunho temporário da tela de revisão.
      saved INTEGER NOT NULL DEFAULT 0 CHECK (saved IN (0, 1)),
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS ticket_draft_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      draft_id INTEGER NOT NULL REFERENCES ticket_drafts(id) ON DELETE CASCADE ON UPDATE CASCADE,
      file_name TEXT NOT NULL CHECK (length(trim(file_name)) > 0),
      stored_name TEXT NOT NULL UNIQUE CHECK (length(trim(stored_name)) > 0),
      mime_type TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0 CHECK (size >= 0),
      created_at ${createdAt}
    );

    -- Leitura por usuário: alimenta o filtro de chamados ainda não visualizados.
    CREATE TABLE IF NOT EXISTS ticket_views (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      viewed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      PRIMARY KEY (user_id, ticket_id)
    );

    -- Última mensagem pública já lida pelo solicitante em cada chamado. Alimenta
    -- a faixa de alerta de resposta da equipe.
    CREATE TABLE IF NOT EXISTS ticket_message_reads (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      last_message_id INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      PRIMARY KEY (user_id, ticket_id)
    );

    -- Log geral: registros independentes das tabelas de origem, preservados mesmo
    -- quando o usuário, equipamento ou chamado relacionado é alterado/excluído.
    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL
        CHECK (kind IN ('chamado', 'mensagem', 'equipamento', 'estoque', 'usuario', 'setor', 'fila', 'insumo', 'sessao', 'sistema')),
      action TEXT NOT NULL CHECK (length(trim(action)) > 0),
      actor_id INTEGER,
      actor_name TEXT NOT NULL DEFAULT '',
      user_id INTEGER,
      user_name TEXT NOT NULL DEFAULT '',
      ticket_id INTEGER,
      equipment_id INTEGER,
      equipment_name TEXT NOT NULL DEFAULT '',
      team_id INTEGER,
      team_name TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
      detail TEXT NOT NULL DEFAULT '',
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      expires_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS form_fields (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL DEFAULT 'chamado'
        CHECK (scope IN ('chamado', 'equipamento', 'impressora', 'insumo')),
      field_key TEXT NOT NULL CHECK (length(trim(field_key)) > 0),
      label TEXT NOT NULL CHECK (length(trim(label)) >= 2),
      field_type TEXT NOT NULL DEFAULT 'text'
        CHECK (field_type IN ('text', 'textarea', 'select', 'number', 'date')),
      placeholder TEXT NOT NULL DEFAULT '',
      required INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0, 1)),
      width TEXT NOT NULL DEFAULT 'full' CHECK (width IN ('full', 'half')),
      position INTEGER NOT NULL DEFAULT 0,
      visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
      system INTEGER NOT NULL DEFAULT 0 CHECK (system IN (0, 1)),
      created_at ${createdAt},
      UNIQUE (scope, field_key)
    );

    -- Respostas dos campos personalizados de equipamentos e insumos.
    CREATE TABLE IF NOT EXISTS equipment_field_values (
      equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE ON UPDATE CASCADE,
      field_id INTEGER NOT NULL REFERENCES form_fields(id) ON DELETE CASCADE ON UPDATE CASCADE,
      value TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (equipment_id, field_id)
    );

    CREATE TABLE IF NOT EXISTS supply_field_values (
      supply_id INTEGER NOT NULL REFERENCES print_supplies(id) ON DELETE CASCADE ON UPDATE CASCADE,
      field_id INTEGER NOT NULL REFERENCES form_fields(id) ON DELETE CASCADE ON UPDATE CASCADE,
      value TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (supply_id, field_id)
    );

    CREATE TABLE IF NOT EXISTS printer_field_values (
      printer_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE ON UPDATE CASCADE,
      field_id INTEGER NOT NULL REFERENCES form_fields(id) ON DELETE CASCADE ON UPDATE CASCADE,
      value TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (printer_id, field_id)
    );

    CREATE TABLE IF NOT EXISTS form_field_options (
      field_id INTEGER NOT NULL REFERENCES form_fields(id) ON DELETE CASCADE ON UPDATE CASCADE,
      position INTEGER NOT NULL CHECK (position >= 1),
      value TEXT NOT NULL CHECK (length(trim(value)) > 0),
      PRIMARY KEY (field_id, position)
    );

    CREATE TABLE IF NOT EXISTS ticket_field_values (
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      field_id INTEGER NOT NULL REFERENCES form_fields(id) ON DELETE CASCADE ON UPDATE CASCADE,
      value TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (ticket_id, field_id)
    );

    CREATE TABLE IF NOT EXISTS ticket_column_prefs (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      column_key TEXT NOT NULL CHECK (length(trim(column_key)) > 0),
      position INTEGER NOT NULL CHECK (position >= 1),
      visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
      PRIMARY KEY (user_id, column_key)
    );

    -- Larguras e ordem das colunas escolhidas por cada usuário, por lista.
    CREATE TABLE IF NOT EXISTS table_column_prefs (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      table_key TEXT NOT NULL CHECK (length(trim(table_key)) > 0),
      widths TEXT NOT NULL DEFAULT '{}',
      layout TEXT NOT NULL DEFAULT '{}',
      updated_at ${createdAt},
      PRIMARY KEY (user_id, table_key)
    );

    -- Áreas do estoque de insumos (impressão, informática e as que vierem depois).
    -- A lista de categorias da requisição de material é lida desta tabela.
    CREATE TABLE IF NOT EXISTS supply_areas (
      slug TEXT PRIMARY KEY CHECK (length(trim(slug)) > 0),
      label TEXT NOT NULL CHECK (length(trim(label)) >= 2),
      noun TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS print_supplies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      -- Modelo do item (usado nos insumos de informática, ex.: mouse MX Master 3).
      model TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL
        CHECK (category IN ('toner', 'tinta', 'drum', 'papel', 'etiqueta', 'ribbon',
                            'mouse', 'teclado', 'cabo', 'memoria', 'armazenamento',
                            'fonte', 'adaptador', 'webcam', 'headset', 'outro')),
      unit TEXT NOT NULL DEFAULT 'unidade'
        CHECK (unit IN ('unidade', 'caixa', 'pacote', 'rolo', 'resma')),
      min_stock INTEGER NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
      branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE,
      notes TEXT NOT NULL DEFAULT '',
      photo_path TEXT NOT NULL DEFAULT '',
      -- Área do estoque; novas áreas (ex.: escritório) entram por cadastro em supply_areas.
      area TEXT NOT NULL DEFAULT 'impressao'
        REFERENCES supply_areas(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
      created_at ${createdAt}
    );

    -- Livro do estoque: o saldo é a soma das entradas menos as saídas de cada insumo.
    CREATE TABLE IF NOT EXISTS print_supply_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supply_id INTEGER NOT NULL REFERENCES print_supplies(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      printer_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL ON UPDATE CASCADE,
      -- Insumo de informática: equipamento em que o item foi instalado/utilizado.
      equipment_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL ON UPDATE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('entrada', 'saida')),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      notes TEXT NOT NULL DEFAULT '',
      -- Papel A4: setor e usuário que solicitaram a resma, e a data efetiva da movimentação.
      sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL ON UPDATE CASCADE,
      requester_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      moved_at TEXT,
      created_at ${createdAt}
    );

    -- Tipos de e-mail do módulo E-mail (ex.: requisição de material). Cada tipo tem o
    -- próprio modelo de assunto/corpo e a própria lista de destinatários.
    CREATE TABLE IF NOT EXISTS email_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(slug)) > 0),
      label TEXT NOT NULL CHECK (length(trim(label)) >= 2),
      description TEXT NOT NULL DEFAULT '',
      subject_template TEXT NOT NULL DEFAULT '',
      body_template TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS email_recipients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email_type_id INTEGER NOT NULL REFERENCES email_types(id) ON DELETE CASCADE ON UPDATE CASCADE,
      address TEXT NOT NULL CHECK (instr(address, '@') > 1),
      name TEXT NOT NULL DEFAULT '',
      -- "to" recebe direto; "cc" recebe em cópia.
      kind TEXT NOT NULL DEFAULT 'to' CHECK (kind IN ('to', 'cc')),
      created_at ${createdAt},
      UNIQUE (email_type_id, address)
    );

    -- Caixas do módulo E-mail: rascunho (prévia gerada), enviado e excluído.
    CREATE TABLE IF NOT EXISTS email_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email_type_id INTEGER NOT NULL REFERENCES email_types(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      status TEXT NOT NULL DEFAULT 'rascunho'
        CHECK (status IN ('rascunho', 'enviado', 'excluido')),
      subject TEXT NOT NULL DEFAULT '',
      body_html TEXT NOT NULL DEFAULT '',
      sender TEXT NOT NULL DEFAULT '',
      area TEXT REFERENCES supply_areas(slug) ON UPDATE CASCADE ON DELETE SET NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      -- Motor que gerou o corpo: "ia" ou "modelo" (quando não há IA configurada).
      ai_source TEXT NOT NULL DEFAULT '' CHECK (ai_source IN ('', 'ia', 'modelo')),
      -- PRAZO/NECESSIDADE informado na requisição: conforme disponibilidade,
      -- imediato ou uma data específica.
      needed_by TEXT NOT NULL DEFAULT ''
        CHECK (needed_by IN ('', 'disponibilidade', 'imediato', 'data')),
      needed_date TEXT NOT NULL DEFAULT '',
      error TEXT NOT NULL DEFAULT '',
      created_at ${createdAt},
      updated_at ${createdAt},
      sent_at TEXT,
      deleted_at TEXT
    );

    -- Cópia dos destinatários no momento da geração (a configuração pode mudar depois).
    CREATE TABLE IF NOT EXISTS email_message_recipients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL REFERENCES email_messages(id) ON DELETE CASCADE ON UPDATE CASCADE,
      address TEXT NOT NULL CHECK (instr(address, '@') > 1),
      name TEXT NOT NULL DEFAULT '',
      -- "to" para destinatários diretos; "cc" para cópia.
      kind TEXT NOT NULL DEFAULT 'to' CHECK (kind IN ('to', 'cc')),
      position INTEGER NOT NULL DEFAULT 0
    );

    -- Cópia dos itens da requisição: o nome/unidade ficam gravados mesmo se o
    -- insumo for excluído do catálogo depois.
    CREATE TABLE IF NOT EXISTS email_message_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL REFERENCES email_messages(id) ON DELETE CASCADE ON UPDATE CASCADE,
      supply_id INTEGER REFERENCES print_supplies(id) ON DELETE SET NULL ON UPDATE CASCADE,
      supply_name TEXT NOT NULL CHECK (length(trim(supply_name)) > 0),
      unit TEXT NOT NULL DEFAULT 'unidade',
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      stock INTEGER NOT NULL DEFAULT 0,
      position INTEGER NOT NULL DEFAULT 0
    );

    -- Anexos do e-mail: o arquivo fica em data/uploads e a mensagem guarda a cópia
    -- do nome/tipo, mesmo que o upload seja removido depois.
    CREATE TABLE IF NOT EXISTS email_message_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL REFERENCES email_messages(id) ON DELETE CASCADE ON UPDATE CASCADE,
      file_name TEXT NOT NULL CHECK (length(trim(file_name)) > 0),
      stored_name TEXT NOT NULL CHECK (length(trim(stored_name)) > 0),
      mime_type TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0 CHECK (size >= 0),
      position INTEGER NOT NULL DEFAULT 0,
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS dashboard_widgets (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      scope TEXT NOT NULL DEFAULT 'principal'
        CHECK (scope IN ('principal', 'chamados', 'equipamentos', 'insumos', 'informatica')),
      widget_key TEXT NOT NULL CHECK (length(trim(widget_key)) > 0),
      position INTEGER NOT NULL CHECK (position >= 1),
      visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
      PRIMARY KEY (user_id, scope, widget_key)
    );

    -- Preferências gerais do sistema, como o uso de IA na triagem dos chamados.
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY CHECK (length(trim(key)) > 0),
      value TEXT NOT NULL DEFAULT '',
      updated_at ${createdAt}
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_status_updated ON tickets(status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tickets_requester ON tickets(requester_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tickets_assignee ON tickets(assignee_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_team ON tickets(team_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_category ON tickets(category_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_equipment ON tickets(equipment_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_sector ON tickets(sector_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_created ON tickets(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_messages_ticket ON ticket_messages(ticket_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_messages_author ON ticket_messages(author_id);
    CREATE INDEX IF NOT EXISTS idx_events_ticket ON ticket_events(ticket_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_events_actor ON ticket_events(actor_id);
    CREATE INDEX IF NOT EXISTS idx_equipment_user ON equipment(user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_equipment_asset ON equipment(asset_tag) WHERE asset_tag <> '';
    CREATE INDEX IF NOT EXISTS idx_form_options_kind ON form_options(kind, name);
    CREATE INDEX IF NOT EXISTS idx_form_fields_position ON form_fields(visible, position);
    CREATE INDEX IF NOT EXISTS idx_tfv_field ON ticket_field_values(field_id);
    CREATE INDEX IF NOT EXISTS idx_tfv_field_value ON ticket_field_values(field_id, value);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_dashboard_widgets_user ON dashboard_widgets(user_id, position);
    CREATE INDEX IF NOT EXISTS idx_dashboard_widgets_scope ON dashboard_widgets(user_id, scope, position);
    CREATE INDEX IF NOT EXISTS idx_ticket_column_prefs_user ON ticket_column_prefs(user_id, position);
    CREATE INDEX IF NOT EXISTS idx_printer_field_values_field ON printer_field_values(field_id);
    CREATE INDEX IF NOT EXISTS idx_print_supplies_category ON print_supplies(category, name);
    CREATE INDEX IF NOT EXISTS idx_print_supplies_area ON print_supplies(area, name);
    CREATE INDEX IF NOT EXISTS idx_print_movements_supply ON print_supply_movements(supply_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_print_movements_printer ON print_supply_movements(printer_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_print_movements_created ON print_supply_movements(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_equipment_category ON equipment(category, status);
    CREATE INDEX IF NOT EXISTS idx_equipment_sector ON equipment(sector_id);
    CREATE INDEX IF NOT EXISTS idx_form_fields_scope ON form_fields(scope, visible, position);
    CREATE INDEX IF NOT EXISTS idx_equipment_field_values_field ON equipment_field_values(field_id);
    CREATE INDEX IF NOT EXISTS idx_supply_field_values_field ON supply_field_values(field_id);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_kind ON activity_logs(kind, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_actor ON activity_logs(actor_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_equipment ON activity_logs(equipment_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_team ON activity_logs(team_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_priority ON activity_logs(priority, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket ON ticket_attachments(ticket_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ticket_views_ticket ON ticket_views(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_email_recipients_type ON email_recipients(email_type_id, name);
    CREATE INDEX IF NOT EXISTS idx_email_messages_status ON email_messages(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_email_messages_type ON email_messages(email_type_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_email_messages_author ON email_messages(created_by, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_email_recipients_message ON email_message_recipients(message_id, position);
    CREATE INDEX IF NOT EXISTS idx_email_items_message ON email_message_items(message_id, position);
    CREATE INDEX IF NOT EXISTS idx_email_attachments_message ON email_message_attachments(message_id, position);
  `);
}

/** DDL reutilizada pelas migrações que reconstroem as tabelas. */
function formFieldsDdl(name: string) {
  return `CREATE TABLE ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scope TEXT NOT NULL DEFAULT 'chamado'
      CHECK (scope IN ('chamado', 'equipamento', 'impressora', 'insumo')),
    field_key TEXT NOT NULL CHECK (length(trim(field_key)) > 0),
    label TEXT NOT NULL CHECK (length(trim(label)) >= 2),
    field_type TEXT NOT NULL DEFAULT 'text'
      CHECK (field_type IN ('text', 'textarea', 'select', 'number', 'date')),
    placeholder TEXT NOT NULL DEFAULT '',
    required INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0, 1)),
    width TEXT NOT NULL DEFAULT 'full' CHECK (width IN ('full', 'half')),
    position INTEGER NOT NULL DEFAULT 0,
    visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
    system INTEGER NOT NULL DEFAULT 0 CHECK (system IN (0, 1)),
    created_at ${createdAt},
    UNIQUE (scope, field_key)
  )`;
}

/**
 * v6 — categorias de equipamento (computador, smartphone e outros) com os campos
 * específicos de cada uma, setor responsável e status "livre" no lugar de "estoque".
 */
function upgradeToV6(db: DatabaseSync) {
  if (tableExists(db, "equipment")) {
    rebuild(
      db,
      "equipment",
      [
        ["id", "id"],
        ["name", "trim(name)"],
        [
          "category",
          "CASE WHEN type IN ('notebook','desktop') THEN 'computador' WHEN type = 'celular' THEN 'smartphone' ELSE 'outro' END",
        ],
        ["asset_tag", "trim(COALESCE(asset_tag, ''))"],
        ["type", "type"],
        ["brand", "COALESCE(brand, '')"],
        ["model", "COALESCE(model, '')"],
        ["serial", "COALESCE(serial, '')"],
        ["location", "COALESCE(location, '')"],
        ["user_id", "user_id"],
        ["sector_id", "NULL"],
        ["status", "CASE WHEN status = 'estoque' THEN 'livre' ELSE status END"],
        ["processor", "''"],
        ["cpu_frequency", "''"],
        ["generation", "''"],
        ["ram", "''"],
        ["ram_type", "''"],
        ["storage_type", "''"],
        ["storage_gb", "''"],
        ["phone_number", "''"],
        ["contact_email", "''"],
        ["imei1", "''"],
        ["imei2", "''"],
        ["notes", "COALESCE(notes, '')"],
        ["created_at", "created_at"],
      ],
      equipmentDdl,
    );
  }

  createSchema(db);

  // Setor do equipamento também pode ser editado no construtor do formulário.
  const sectorField = db
    .prepare("SELECT id FROM form_fields WHERE scope = 'equipamento' AND field_key = 'sector_id'")
    .get();
  if (!sectorField) {
    const last = db
      .prepare("SELECT COALESCE(MAX(position), -1) AS position FROM form_fields WHERE scope = 'equipamento'")
      .get() as { position: number };
    db.prepare(
      `INSERT INTO form_fields (scope, field_key, label, field_type, placeholder, required, width, position, visible, system, created_at)
       VALUES ('equipamento', 'sector_id', 'Setor', 'select', '', 0, 'half', ?, 1, 1, ?)`,
    ).run(last.position + 1, iso(new Date()));
  }
}

/**
 * v7 — impressoras passam a ser equipamentos (categoria "impressora"), com campos
 * personalizáveis e movimentações de insumos apontando para `equipment`.
 */
function upgradeToV7(db: DatabaseSync) {
  // 1. Equipamentos ganham a categoria impressora e o tipo de impressão.
  if (tableExists(db, "equipment")) {
    rebuild(
      db,
      "equipment",
      [
        ["id", "id"],
        ["name", "trim(name)"],
        ["category", "category"],
        ["printer_kind", "''"],
        ["asset_tag", "trim(COALESCE(asset_tag, ''))"],
        ["type", "type"],
        ["brand", "COALESCE(brand, '')"],
        ["model", "COALESCE(model, '')"],
        ["serial", "COALESCE(serial, '')"],
        ["location", "COALESCE(location, '')"],
        ["user_id", "user_id"],
        ["sector_id", "sector_id"],
        ["status", "status"],
        ["processor", "COALESCE(processor, '')"],
        ["cpu_frequency", "COALESCE(cpu_frequency, '')"],
        ["generation", "COALESCE(generation, '')"],
        ["ram", "COALESCE(ram, '')"],
        ["ram_type", "COALESCE(ram_type, '')"],
        ["storage_type", "COALESCE(storage_type, '')"],
        ["storage_gb", "COALESCE(storage_gb, '')"],
        ["phone_number", "COALESCE(phone_number, '')"],
        ["contact_email", "COALESCE(contact_email, '')"],
        ["imei1", "COALESCE(imei1, '')"],
        ["imei2", "COALESCE(imei2, '')"],
        ["notes", "COALESCE(notes, '')"],
        ["created_at", "created_at"],
      ],
      equipmentDdl,
    );
  }

  // 2. Formulários aceitam o escopo impressora.
  if (tableExists(db, "form_fields")) {
    rebuild(
      db,
      "form_fields",
      [
        ["id", "id"],
        ["scope", "scope"],
        ["field_key", "field_key"],
        ["label", "label"],
        ["field_type", "field_type"],
        ["placeholder", "COALESCE(placeholder, '')"],
        ["required", "COALESCE(required, 0)"],
        ["width", "width"],
        ["position", "COALESCE(position, 0)"],
        ["visible", "COALESCE(visible, 1)"],
        ["system", "COALESCE(system, 0)"],
        ["created_at", "created_at"],
      ],
      formFieldsDdl,
    );
  }

  // 3. Migra o parque legado para equipment e reaponte as movimentações.
  if (tableExists(db, "printers")) {
    const printers = db.prepare("SELECT * FROM printers").all() as Array<{
      id: number;
      name: string;
      kind: "toner" | "tinta" | "termica";
      brand: string;
      model: string;
      location: string;
      active: number;
      notes: string;
      created_at: string;
    }>;

    db.exec("CREATE TEMP TABLE printer_map (old_id INTEGER PRIMARY KEY, equipment_id INTEGER)");
    const insertEquipment = db.prepare(
      `INSERT INTO equipment (
         category, printer_kind, name, type, brand, model, location, status, notes, created_at
       ) VALUES ('impressora', ?, ?, 'impressora', ?, ?, ?, ?, ?, ?)`,
    );
    const insertMap = db.prepare(
      "INSERT INTO printer_map (old_id, equipment_id) VALUES (?, ?)",
    );

    for (const printer of printers) {
      const created = insertEquipment.run(
        printer.kind,
        printer.name,
        printer.brand,
        printer.model,
        printer.location,
        printer.active ? "em_uso" : "descartado",
        printer.notes,
        printer.created_at,
      );
      insertMap.run(printer.id, Number(created.lastInsertRowid));
    }

    db.exec(`
      UPDATE print_supply_movements
         SET printer_id = (SELECT m.equipment_id FROM printer_map m WHERE m.old_id = print_supply_movements.printer_id)
       WHERE printer_id IS NOT NULL
    `);

    // A FK de printer_id passa a apontar para equipment.
    rebuild(
      db,
      "print_supply_movements",
      [
        ["id", "id"],
        ["supply_id", "supply_id"],
        ["printer_id", "printer_id"],
        ["kind", "kind"],
        ["quantity", "quantity"],
        ["actor_id", "actor_id"],
        ["notes", "COALESCE(notes, '')"],
        ["created_at", "created_at"],
      ],
      printMovementsDdl,
    );

    db.exec("DROP TABLE printers");
    db.exec("DROP TABLE printer_map");
  }

  createSchema(db);

  seedScopedFormFields(db, "impressora", [
    ["name", "Nome da impressora", "text", "Ex.: Impressora A4 01", true, "full"],
    ["printer_kind", "Tipo de impressão", "select", "", true, "half"],
    ["asset_tag", "Patrimônio", "text", "PAT-0123", false, "half"],
    ["brand", "Marca", "text", "", false, "half"],
    ["model", "Modelo", "text", "", false, "half"],
    ["location", "Localização", "text", "Recepção · 2º andar", false, "half"],
    ["active", "Situação da impressora", "select", "", false, "half"],
    ["notes", "Observações", "textarea", "", false, "full"],
  ]);
}

const TICKET_CATEGORY_NAMES = [
  "Helpdesk",
  "Hardware",
  "Rede e Internet",
  "E-mail",
  "Microsoft 365",
  "DBS Core",
  "Impressoras",
  "Telefonia",
  "CFTV",
  "Backup e Recuperação",
  "Acessos e Permissões",
  "Solicitação de Equipamentos",
  "Solicitação de Software",
  "Solicitação de Insumos",
  "Outros",
];

/** Garante o campo Patrimônio visível em um formulário de inventário. */
function ensureAssetTagField(db: DatabaseSync, scope: "equipamento" | "impressora") {
  if (!tableExists(db, "form_fields")) return;
  const existing = db
    .prepare("SELECT id, visible FROM form_fields WHERE scope = ? AND field_key = 'asset_tag'")
    .get(scope) as { id: number; visible: number } | undefined;
  if (existing) {
    if (existing.visible !== 1) {
      db.prepare("UPDATE form_fields SET visible = 1 WHERE id = ?").run(existing.id);
    }
    return;
  }

  db.prepare("UPDATE form_fields SET position = position + 1 WHERE scope = ? AND position >= 1").run(
    scope,
  );
  db.prepare(
    `INSERT INTO form_fields
       (scope, field_key, label, field_type, placeholder, required, width, position, visible, system, created_at)
     VALUES (?, 'asset_tag', 'Patrimônio', 'text', 'PAT-0123', 0, 'half', 1, 1, 1, ?)`,
  ).run(scope, iso(new Date()));
}

/**
 * v8 — chamados podem ficar sem fila, o catálogo de categorias é o da operação atual,
 * Outros ganha tipos próprios, impressoras ganham patrimônio e o log geral é criado.
 */
function upgradeToV8(db: DatabaseSync) {
  if (tableExists(db, "equipment")) {
    rebuild(
      db,
      "equipment",
      [
        ["id", "id"],
        ["name", "trim(name)"],
        ["category", "category"],
        ["printer_kind", "COALESCE(printer_kind, '')"],
        ["asset_tag", "trim(COALESCE(asset_tag, ''))"],
        ["type", "type"],
        ["brand", "COALESCE(brand, '')"],
        ["model", "COALESCE(model, '')"],
        ["serial", "COALESCE(serial, '')"],
        ["location", "COALESCE(location, '')"],
        ["user_id", "user_id"],
        ["sector_id", "sector_id"],
        ["status", "status"],
        ["processor", "COALESCE(processor, '')"],
        ["cpu_frequency", "COALESCE(cpu_frequency, '')"],
        ["generation", "COALESCE(generation, '')"],
        ["ram", "COALESCE(ram, '')"],
        ["ram_type", "COALESCE(ram_type, '')"],
        ["storage_type", "COALESCE(storage_type, '')"],
        ["storage_gb", "COALESCE(storage_gb, '')"],
        ["phone_number", "COALESCE(phone_number, '')"],
        ["contact_email", "COALESCE(contact_email, '')"],
        ["imei1", "COALESCE(imei1, '')"],
        ["imei2", "COALESCE(imei2, '')"],
        ["notes", "COALESCE(notes, '')"],
        ["created_at", "created_at"],
      ],
      equipmentDdl,
    );
  }

  if (tableExists(db, "tickets")) rebuildTickets(db);

  createSchema(db);

  // A lista de categorias passa a ser exatamente a definida para a operação.
  if (tableExists(db, "tickets")) db.prepare("UPDATE tickets SET category_id = NULL").run();
  db.prepare("DELETE FROM categories").run();
  const insertCategory = db.prepare(
    "INSERT OR IGNORE INTO categories (name, team_id) VALUES (?, NULL)",
  );
  for (const name of TICKET_CATEGORY_NAMES) insertCategory.run(name);

  ensureAssetTagField(db, "equipamento");
  ensureAssetTagField(db, "impressora");
}

/** v9 — fotos de usuários, equipamentos e insumos, anexos de chamados e drum de imagem. */
function upgradeToV9(db: DatabaseSync) {
  if (tableExists(db, "users") && !columnExists(db, "users", "photo_path")) {
    db.exec("ALTER TABLE users ADD COLUMN photo_path TEXT NOT NULL DEFAULT ''");
  }
  if (tableExists(db, "equipment") && !columnExists(db, "equipment", "photo_path")) {
    db.exec("ALTER TABLE equipment ADD COLUMN photo_path TEXT NOT NULL DEFAULT ''");
  }

  if (tableExists(db, "print_supplies") && !columnExists(db, "print_supplies", "photo_path")) {
    rebuild(
      db,
      "print_supplies",
      [
        ["id", "id"],
        ["name", "trim(name)"],
        ["category", "category"],
        ["unit", "unit"],
        ["min_stock", "COALESCE(min_stock, 0)"],
        ["notes", "COALESCE(notes, '')"],
        ["photo_path", "''"],
        ["created_at", "created_at"],
      ],
      printSuppliesDdl,
    );
  }

  createSchema(db);
}

/** v10 — modo do painel por usuário e encerramento com cancelamento do chamado. */
function upgradeToV10(db: DatabaseSync) {
  if (tableExists(db, "users") && !columnExists(db, "users", "dashboard_mode")) {
    db.exec(
      "ALTER TABLE users ADD COLUMN dashboard_mode TEXT NOT NULL DEFAULT 'ambos' CHECK (dashboard_mode IN ('resumo', 'dashboard', 'ambos'))",
    );
  }
  if (tableExists(db, "tickets")) rebuildTickets(db);
  createSchema(db);
}

/** v11 — controle individual de chamados visualizados. */
function upgradeToV11(db: DatabaseSync) {
  createSchema(db);
}

/** v12 — desfazer movimentações com lançamento compensatório e vínculo entre os registros. */
function upgradeToV12(db: DatabaseSync) {
  if (tableExists(db, "print_supply_movements")) {
    if (!columnExists(db, "print_supply_movements", "reversed_at")) {
      db.exec("ALTER TABLE print_supply_movements ADD COLUMN reversed_at TEXT");
    }
    if (!columnExists(db, "print_supply_movements", "reversed_by_id")) {
      db.exec("ALTER TABLE print_supply_movements ADD COLUMN reversed_by_id INTEGER");
    }
    if (!columnExists(db, "print_supply_movements", "reversal_of_id")) {
      db.exec("ALTER TABLE print_supply_movements ADD COLUMN reversal_of_id INTEGER");
    }
  }
  createSchema(db);
}

/**
 * v13 — layout próprio para cada painel (principal, chamados, equipamentos e insumos).
 * O layout antigo do usuário passa a ser o do painel principal.
 */
function upgradeToV13(db: DatabaseSync) {
  rebuild(
    db,
    "dashboard_widgets",
    [
      ["user_id", "user_id"],
      ["scope", "'principal'"],
      ["widget_key", "widget_key"],
      ["position", "position"],
      ["visible", "COALESCE(visible, 1)"],
    ],
    dashboardWidgetsDdl,
  );
  createSchema(db);
}

/** v14 — situação "Com defeito" no inventário, além de manutenção. */
function upgradeToV14(db: DatabaseSync) {
  rebuild(
    db,
    "equipment",
    [
      ["id", "id"],
      ["name", "trim(name)"],
      ["category", "category"],
      ["printer_kind", "COALESCE(printer_kind, '')"],
      ["asset_tag", "COALESCE(asset_tag, '')"],
      ["photo_path", "COALESCE(photo_path, '')"],
      ["type", "type"],
      ["brand", "COALESCE(brand, '')"],
      ["model", "COALESCE(model, '')"],
      ["serial", "COALESCE(serial, '')"],
      ["location", "COALESCE(location, '')"],
      ["user_id", "user_id"],
      ["sector_id", "sector_id"],
      [
        "status",
        "CASE WHEN status = 'estoque' THEN 'livre' WHEN status IN ('livre','em_uso','manutencao','defeito','descartado') THEN status ELSE 'livre' END",
      ],
      ["processor", "COALESCE(processor, '')"],
      ["cpu_frequency", "COALESCE(cpu_frequency, '')"],
      ["generation", "COALESCE(generation, '')"],
      ["ram", "COALESCE(ram, '')"],
      ["ram_type", "COALESCE(ram_type, '')"],
      ["storage_type", "COALESCE(storage_type, '')"],
      ["storage_gb", "COALESCE(storage_gb, '')"],
      ["phone_number", "COALESCE(phone_number, '')"],
      ["contact_email", "COALESCE(contact_email, '')"],
      ["imei1", "COALESCE(imei1, '')"],
      ["imei2", "COALESCE(imei2, '')"],
      ["notes", "COALESCE(notes, '')"],
      ["created_at", "created_at"],
    ],
    equipmentDdl,
  );
  createSchema(db);
}

/** v15 — configurações gerais do sistema (chave/valor), a começar pelo uso de IA na triagem. */
function upgradeToV15(db: DatabaseSync) {
  createSchema(db);
}

/** v16 — rascunhos de abertura: o chamado só entra na fila após a confirmação. */
function upgradeToV16(db: DatabaseSync) {
  createSchema(db);
}

/** v17 — leitura das mensagens por usuário (faixa de resposta da equipe). */
function upgradeToV17(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ticket_message_reads (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      last_message_id INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      PRIMARY KEY (user_id, ticket_id)
    );
  `);
}

/**
 * v18 — nova categoria para pedidos de insumo de impressão (toner, tinta, papel etc.),
 * separando a reposição de estoque dos defeitos da impressora.
 */
function upgradeToV18(db: DatabaseSync) {
  if (!tableExists(db, "categories")) return;
  db.prepare("INSERT OR IGNORE INTO categories (name, team_id) VALUES (?, NULL)").run(
    "Solicitação de Insumos",
  );
}

/** v19 — larguras de coluna escolhidas por usuário, salvas por lista. */
function upgradeToV19(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS table_column_prefs (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      table_key TEXT NOT NULL CHECK (length(trim(table_key)) > 0),
      widths TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      PRIMARY KEY (user_id, table_key)
    );
  `);
}

/**
 * v20 — ordem e colunas ocultas escolhidas pelo usuário, na mesma linha das larguras.
 * O JSON guarda `{ order: string[], hidden: string[] }` por lista (rota + tabela).
 */
function upgradeToV20(db: DatabaseSync) {
  if (!tableExists(db, "table_column_prefs")) return;
  const columns = db.prepare("PRAGMA table_info(table_column_prefs)").all() as Array<{
    name: string;
  }>;
  if (!columns.some((column) => column.name === "layout")) {
    db.exec("ALTER TABLE table_column_prefs ADD COLUMN layout TEXT NOT NULL DEFAULT '{}'");
  }
}

/**
 * v21 — exclusão feita pelo solicitante, hostname de origem e rascunhos salvos:
 * - `tickets.deleted_by_requester` / `tickets.deleted_at`: o chamado excluído pelo
 *   solicitante desaparece para ele, mas fica no banco fechado para a equipe;
 * - `tickets.requester_host`: máquina de onde o chamado foi aberto;
 * - `ticket_drafts.saved`: separa o rascunho salvo de propósito do temporário.
 */
function upgradeToV21(db: DatabaseSync) {
  if (tableExists(db, "tickets")) {
    if (!columnExists(db, "tickets", "deleted_by_requester")) {
      db.exec("ALTER TABLE tickets ADD COLUMN deleted_by_requester INTEGER NOT NULL DEFAULT 0");
    }
    if (!columnExists(db, "tickets", "deleted_at")) {
      db.exec("ALTER TABLE tickets ADD COLUMN deleted_at TEXT");
    }
    if (!columnExists(db, "tickets", "requester_host")) {
      db.exec("ALTER TABLE tickets ADD COLUMN requester_host TEXT NOT NULL DEFAULT ''");
    }
  }
  if (tableExists(db, "ticket_drafts") && !columnExists(db, "ticket_drafts", "saved")) {
    db.exec("ALTER TABLE ticket_drafts ADD COLUMN saved INTEGER NOT NULL DEFAULT 0");
  }
}

/**
 * v22 — cidades e filiais:
 * - `cities`: cidade cadastrada em Administração;
 * - `branches`: filial dentro da cidade, com técnico responsável opcional;
 * - `users.branch_id`: filial do usuário;
 * - `tickets.branch_id`: filial do solicitante no momento da abertura (histórico).
 */
function upgradeToV22(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      state TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at ${createdAt}
    );

    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES cities(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      name TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) >= 2),
      technician_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      notes TEXT NOT NULL DEFAULT '',
      created_at ${createdAt},
      UNIQUE (city_id, name)
    );
  `);

  if (tableExists(db, "users") && !columnExists(db, "users", "branch_id")) {
    db.exec(
      "ALTER TABLE users ADD COLUMN branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }
  if (tableExists(db, "tickets") && !columnExists(db, "tickets", "branch_id")) {
    db.exec(
      "ALTER TABLE tickets ADD COLUMN branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }

  // Chamados já abertos herdam a filial atual do solicitante.
  db.exec(
    `UPDATE tickets SET branch_id = (SELECT u.branch_id FROM users u WHERE u.id = tickets.requester_id)
      WHERE branch_id IS NULL`,
  );
}

/**
 * v24 — o canal de abertura pelo próprio site deixa de se chamar "Portal" e passa a "Site".
 * Só renomeia o padrão: se o administrador já deu outro nome ao canal, ele é mantido.
 */
function upgradeToV24(db: DatabaseSync) {
  if (!tableExists(db, "form_options")) return;
  db.prepare(
    "UPDATE form_options SET name = 'Site' WHERE kind = 'canal' AND slug = 'portal' AND name IN ('Portal', 'Canal Portal')",
  ).run();
}

/**
 * v25 — "Aguardando solicitante" automático:
 * - `tickets.status_before_waiting`: status que o chamado tinha quando a equipe
 *   respondeu, para voltar a ele assim que o solicitante responder.
 */
function upgradeToV25(db: DatabaseSync) {
  if (tableExists(db, "tickets") && !columnExists(db, "tickets", "status_before_waiting")) {
    db.exec("ALTER TABLE tickets ADD COLUMN status_before_waiting TEXT");
  }
}

/**
 * v26 — o identificador interno do status `fechado` passa a ser `excluido`, alinhado
 * ao rótulo "Excluído". Converte os chamados existentes (inclusive o status guardado
 * para retorno) e recria a tabela para que o CHECK aceite o novo valor.
 */
function upgradeToV26(db: DatabaseSync) {
  if (!tableExists(db, "tickets")) return;

  const has = (column: string) => columnExists(db, "tickets", column);
  // A conversão acontece na cópia para a tabela nova: o CHECK antigo ainda recusaria
  // o valor novo se a atualização fosse feita direto na tabela atual.
  const status = "CASE WHEN status = 'fechado' THEN 'excluido' ELSE status END";
  const statusBeforeWaiting = has("status_before_waiting")
    ? "CASE WHEN status_before_waiting = 'fechado' THEN 'excluido' ELSE status_before_waiting END"
    : "NULL";
  rebuild(
    db,
    "tickets",
    [
      ["id", "id"],
      ["subject", "subject"],
      ["description", "description"],
      ["status", status],
      ["priority", "priority"],
      ["priority_kind", "'prioridade'"],
      ["channel", "channel"],
      ["channel_kind", "'canal'"],
      ["requester_id", "requester_id"],
      ["assignee_id", "assignee_id"],
      ["team_id", "team_id"],
      ["category_id", "category_id"],
      ["equipment_id", has("equipment_id") ? "equipment_id" : "NULL"],
      ["sector_id", has("sector_id") ? "sector_id" : "NULL"],
      ["branch_id", has("branch_id") ? "branch_id" : "NULL"],
      ["created_at", "created_at"],
      ["updated_at", "updated_at"],
      ["first_response_at", "first_response_at"],
      ["resolved_at", "resolved_at"],
      ["closed_at", "closed_at"],
      ["due_response_at", "due_response_at"],
      ["due_resolution_at", "due_resolution_at"],
      ["status_before_waiting", statusBeforeWaiting],
      ["deleted_by_requester", has("deleted_by_requester") ? "deleted_by_requester" : "0"],
      ["deleted_at", has("deleted_at") ? "deleted_at" : "NULL"],
      ["requester_host", has("requester_host") ? "requester_host" : "''"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject TEXT NOT NULL CHECK (length(trim(subject)) >= 5),
      description TEXT NOT NULL CHECK (length(trim(description)) >= 10),
      status TEXT NOT NULL DEFAULT 'aberto'
        CHECK (status IN ('aberto', 'em_andamento', 'aguardando', 'resolvido', 'excluido', 'cancelado')),
      priority TEXT NOT NULL DEFAULT 'media' CHECK (length(trim(priority)) > 0),
      priority_kind TEXT NOT NULL DEFAULT 'prioridade' CHECK (priority_kind = 'prioridade'),
      channel TEXT NOT NULL DEFAULT 'portal' CHECK (length(trim(channel)) > 0),
      channel_kind TEXT NOT NULL DEFAULT 'canal' CHECK (channel_kind = 'canal'),
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL ON UPDATE CASCADE,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL ON UPDATE CASCADE,
      equipment_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL ON UPDATE CASCADE,
      sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL ON UPDATE CASCADE,
      branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE,
      created_at ${createdAt},
      updated_at ${createdAt},
      first_response_at TEXT,
      resolved_at TEXT,
      closed_at TEXT,
      due_response_at TEXT,
      due_resolution_at TEXT,
      status_before_waiting TEXT,
      deleted_by_requester INTEGER NOT NULL DEFAULT 0
        CHECK (deleted_by_requester IN (0, 1)),
      deleted_at TEXT,
      requester_host TEXT NOT NULL DEFAULT '',
      CHECK (closed_at IS NULL OR resolved_at IS NOT NULL),
      FOREIGN KEY (priority_kind, priority)
        REFERENCES form_options(kind, slug) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (channel_kind, channel)
        REFERENCES form_options(kind, slug) ON UPDATE CASCADE ON DELETE RESTRICT
    )`,
  );

  // A reconstrução descarta os índices da tabela; eles são recriados aqui.
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_status_updated ON tickets(status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tickets_requester ON tickets(requester_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tickets_assignee ON tickets(assignee_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_team ON tickets(team_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_category ON tickets(category_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_equipment ON tickets(equipment_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_sector ON tickets(sector_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_created ON tickets(created_at DESC);
  `);
}

/**
 * v27 — caixa de excluídos por usuário:
 * - `tickets.deleted_by`: quem excluiu o chamado, para cada usuário enxergar apenas a
 *   própria caixa (o administrador enxerga a de todos);
 * - chamados já excluídos antes desta versão ficam com o solicitante como autor.
 */
function upgradeToV27(db: DatabaseSync) {
  if (!tableExists(db, "tickets")) return;
  if (!columnExists(db, "tickets", "deleted_by")) {
    db.exec(
      "ALTER TABLE tickets ADD COLUMN deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }
  db.exec(
    `UPDATE tickets SET deleted_by = requester_id
      WHERE deleted_by IS NULL AND deleted_by_requester = 1`,
  );
  db.exec("CREATE INDEX IF NOT EXISTS idx_tickets_deleted_by ON tickets(deleted_by)");
}

/**
 * v28 — vários técnicos responsáveis por filial:
 * - `branch_technicians`: vínculo ordenado entre filial e técnicos (o primeiro é o
 *   responsável principal, mantido em `branches.technician_id` para a atribuição
 *   automática dos chamados);
 * - os técnicos já vinculados em `branches.technician_id` viram o primeiro da lista.
 */
function upgradeToV28(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS branch_technicians (
      branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE ON UPDATE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      position INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (branch_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_branch_technicians_user ON branch_technicians(user_id);
  `);
  db.exec(`
    INSERT OR IGNORE INTO branch_technicians (branch_id, user_id, position)
       SELECT id, technician_id, 1 FROM branches WHERE technician_id IS NOT NULL
  `);
}

/**
 * v29 — filial nos setores:
 * - `sectors.branch_id`: filial a que o setor pertence (opcional);
 * - excluir a filial apenas desfaz o vínculo do setor, sem apagar o cadastro.
 */
function upgradeToV29(db: DatabaseSync) {
  if (tableExists(db, "sectors") && !columnExists(db, "sectors", "branch_id")) {
    db.exec(
      "ALTER TABLE sectors ADD COLUMN branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_sectors_branch ON sectors(branch_id)");
}

/**
 * v30 — setor em mais de uma filial:
 * - `sector_branches`: vínculos do setor com as filiais (a primeira escolhida continua
 *   em `sectors.branch_id`, usada pelas regras que precisam de uma filial principal);
 * - a filial já cadastrada em cada setor vira o primeiro vínculo da lista.
 */
function upgradeToV30(db: DatabaseSync) {
  if (!tableExists(db, "sectors")) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS sector_branches (
      sector_id INTEGER NOT NULL REFERENCES sectors(id) ON DELETE CASCADE ON UPDATE CASCADE,
      branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE ON UPDATE CASCADE,
      PRIMARY KEY (sector_id, branch_id)
    );
    CREATE INDEX IF NOT EXISTS idx_sector_branches_branch ON sector_branches(branch_id);
  `);
  db.exec(`
    INSERT OR IGNORE INTO sector_branches (sector_id, branch_id)
       SELECT id, branch_id FROM sectors WHERE branch_id IS NOT NULL
  `);
}

/**
 * v33 — TVs/monitores e rede como categorias próprias:
 * - `equipment.category` aceita 'monitor' e 'rede';
 * - itens que estavam em Outros com tipo de monitor/rede passam para a nova categoria.
 */
function upgradeToV33(db: DatabaseSync) {
  if (!tableExists(db, "equipment")) return;
  const has = (column: string) => columnExists(db, "equipment", column);
  rebuild(
    db,
    "equipment",
    [
      ["id", "id"],
      ["name", "trim(name)"],
      ["category", "category"],
      ["printer_kind", has("printer_kind") ? "COALESCE(printer_kind, '')" : "''"],
      ["asset_tag", has("asset_tag") ? "COALESCE(asset_tag, '')" : "''"],
      ["photo_path", has("photo_path") ? "COALESCE(photo_path, '')" : "''"],
      ["type", "type"],
      ["brand", "COALESCE(brand, '')"],
      ["model", "COALESCE(model, '')"],
      ["serial", "COALESCE(serial, '')"],
      ["location", "COALESCE(location, '')"],
      ["user_id", "user_id"],
      ["sector_id", has("sector_id") ? "sector_id" : "NULL"],
      ["branch_id", has("branch_id") ? "branch_id" : "NULL"],
      ["status", "status"],
      ["processor", "COALESCE(processor, '')"],
      ["cpu_frequency", "COALESCE(cpu_frequency, '')"],
      ["generation", "COALESCE(generation, '')"],
      ["ram", "COALESCE(ram, '')"],
      ["ram_type", "COALESCE(ram_type, '')"],
      ["storage_type", "COALESCE(storage_type, '')"],
      ["storage_gb", "COALESCE(storage_gb, '')"],
      ["phone_number", "COALESCE(phone_number, '')"],
      ["contact_email", "COALESCE(contact_email, '')"],
      ["imei1", "COALESCE(imei1, '')"],
      ["imei2", "COALESCE(imei2, '')"],
      ["notes", "COALESCE(notes, '')"],
      ["created_at", "created_at"],
    ],
    equipmentDdl,
  );
  db.exec(
    "UPDATE equipment SET category = 'monitor' WHERE category = 'outro' AND type IN ('monitor', 'monitores')",
  );
  db.exec("UPDATE equipment SET category = 'rede' WHERE category = 'outro' AND type = 'rede'");
  createSchema(db);
}

/**
 * v35 — movimentação de papel A4:
 * - `sector_id` e `requester_id`: setor e usuário que solicitaram a resma;
 * - `moved_at`: data efetiva da movimentação, informada no lançamento. O registro
 *   continua com `created_at`, que é imutável.
 */
function upgradeToV35(db: DatabaseSync) {
  if (!tableExists(db, "print_supply_movements")) return;
  if (!columnExists(db, "print_supply_movements", "sector_id")) {
    db.exec(
      "ALTER TABLE print_supply_movements ADD COLUMN sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }
  if (!columnExists(db, "print_supply_movements", "requester_id")) {
    db.exec(
      "ALTER TABLE print_supply_movements ADD COLUMN requester_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }
  if (!columnExists(db, "print_supply_movements", "moved_at")) {
    db.exec("ALTER TABLE print_supply_movements ADD COLUMN moved_at TEXT");
  }
  // Índice criado só depois da coluna existir: as migrações antigas chamam createSchema.
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_print_movements_moved ON print_supply_movements(moved_at DESC)",
  );
  // Registros antigos não têm a data efetiva: usam a data em que foram lançados.
  db.exec("UPDATE print_supply_movements SET moved_at = created_at WHERE moved_at IS NULL");
  createSchema(db);
}

/**
 * v36 — modelo nos insumos: `print_supplies.model` guarda o modelo do item, usado
 * principalmente pelos insumos de informática (mouse, teclado, cabo etc.).
 */
function upgradeToV36(db: DatabaseSync) {
  if (!tableExists(db, "print_supplies")) return;
  if (!columnExists(db, "print_supplies", "model")) {
    db.exec("ALTER TABLE print_supplies ADD COLUMN model TEXT NOT NULL DEFAULT ''");
  }
  createSchema(db);
}

/**
 * v37 — destino das movimentações de insumos de informática:
 * - `equipment_id`: equipamento em que o item movimentado foi instalado. O usuário e o
 *   setor de destino já usam `requester_id` e `sector_id`, antes exclusivos do papel A4.
 */
function upgradeToV37(db: DatabaseSync) {
  if (!tableExists(db, "print_supply_movements")) return;
  if (!columnExists(db, "print_supply_movements", "equipment_id")) {
    db.exec(
      "ALTER TABLE print_supply_movements ADD COLUMN equipment_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_print_movements_equipment ON print_supply_movements(equipment_id, created_at DESC)",
  );
  createSchema(db);
}

/**
 * v38 — módulo de e-mail corporativo (Microsoft Graph):
 * - áreas de insumo em tabela (`supply_areas`), para novas áreas (ex.: escritório)
 *   entrarem por cadastro, sem alterar o schema;
 * - tipos de e-mail com modelo de assunto/corpo e destinatários próprios;
 * - caixas de rascunhos, enviados e excluídos, com cópia dos destinatários e dos
 *   itens da requisição no momento da geração.
 */
function upgradeToV38(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS supply_areas (
      slug TEXT PRIMARY KEY CHECK (length(trim(slug)) > 0),
      label TEXT NOT NULL CHECK (length(trim(label)) >= 2),
      noun TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at ${createdAt}
    )
  `);
  seedSupplyAreas(db);

  // A área do insumo passa a ser validada pela tabela de áreas, não por um CHECK fixo.
  if (tableExists(db, "print_supplies")) {
    const has = (column: string) => columnExists(db, "print_supplies", column);
    rebuild(
      db,
      "print_supplies",
      [
        ["id", "id"],
        ["name", "trim(name)"],
        ["model", has("model") ? "COALESCE(model, '')" : "''"],
        ["category", "category"],
        ["unit", "unit"],
        ["min_stock", "COALESCE(min_stock, 0)"],
        ["branch_id", has("branch_id") ? "branch_id" : "NULL"],
        ["notes", "COALESCE(notes, '')"],
        ["photo_path", has("photo_path") ? "COALESCE(photo_path, '')" : "''"],
        ["area", has("area") ? "area" : "'impressao'"],
        ["created_at", "created_at"],
      ],
      printSuppliesDdl,
    );
  }

  createSchema(db);
  seedEmailTypes(db);
}

/**
 * v39 — módulo E-mail com cópia (Cc), prazo/necessidade e anexos:
 * - `email_recipients.kind` e `email_message_recipients.kind` separam “Para” e “Cc”;
 * - `email_messages.needed_by`/`needed_date` guardam o PRAZO/NECESSIDADE da requisição;
 * - `email_message_attachments` preserva os anexos enviados com cada mensagem.
 */
function upgradeToV39(db: DatabaseSync) {
  const addColumn = (table: string, column: string, ddl: string) => {
    if (!tableExists(db, table) || columnExists(db, table, column)) return;
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  };

  addColumn("email_recipients", "kind", "kind TEXT NOT NULL DEFAULT 'to'");
  addColumn("email_message_recipients", "kind", "kind TEXT NOT NULL DEFAULT 'to'");
  addColumn("email_messages", "needed_by", "needed_by TEXT NOT NULL DEFAULT ''");
  addColumn("email_messages", "needed_date", "needed_date TEXT NOT NULL DEFAULT ''");

  db.exec(`
    CREATE TABLE IF NOT EXISTS email_message_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL REFERENCES email_messages(id) ON DELETE CASCADE ON UPDATE CASCADE,
      file_name TEXT NOT NULL CHECK (length(trim(file_name)) > 0),
      stored_name TEXT NOT NULL CHECK (length(trim(stored_name)) > 0),
      mime_type TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0 CHECK (size >= 0),
      position INTEGER NOT NULL DEFAULT 0,
      created_at ${createdAt}
    );
    CREATE INDEX IF NOT EXISTS idx_email_attachments_message
      ON email_message_attachments(message_id, position);
  `);
}

/**
 * v40 — o modelo de e-mail antigo passa a mostrar o PRAZO/NECESSIDADE.
 *
 * Modelos criados antes da v39 não tinham a linha "Necessidade: {{prazo}}". A
 * migração insere a linha antes da despedida (ou no fim), sem tocar em modelos que
 * já usam o token.
 */
function upgradeToV40(db: DatabaseSync) {
  if (!tableExists(db, "email_types")) return;
  const rows = db
    .prepare(
      "SELECT id, body_template FROM email_types WHERE instr(body_template, '{{prazo}}') = 0",
    )
    .all() as Array<{ id: number; body_template: string }>;
  if (!rows.length) return;
  const update = db.prepare("UPDATE email_types SET body_template = ? WHERE id = ?");
  const needLine = "Necessidade: {{prazo}}";
  for (const row of rows) {
    const body = row.body_template ?? "";
    const farewell = body.toLowerCase().lastIndexOf("atenciosamente");
    if (farewell < 0) {
      update.run(`${body.trimEnd()}\n\n${needLine}`, row.id);
      continue;
    }
    // Modelo em HTML: a linha entra como parágrafo antes da despedida.
    const paragraph = body.lastIndexOf("<p", farewell);
    if (paragraph >= 0 && paragraph > body.lastIndexOf("\n", farewell)) {
      update.run(
        `${body.slice(0, paragraph)}<p>${needLine}</p>${body.slice(paragraph)}`,
        row.id,
      );
      continue;
    }
    const lineStart = body.lastIndexOf("\n", farewell);
    const cut = lineStart >= 0 ? lineStart + 1 : 0;
    update.run(`${body.slice(0, cut)}${needLine}\n\n${body.slice(cut)}`, row.id);
  }
}

/**
 * v43 — integração com o Microsoft 365:
 * - `microsoft_accounts`: a conta Microsoft vinculada por usuário (login
 *   delegado), usada para ler os e-mails e os chats 1:1 do Teams;
 * - `microsoft_intake_items`: registro das mensagens já analisadas, para a mesma
 *   entrada não abrir dois chamados;
 * - canal "Teams" na lista de canais do chamado.
 */
function upgradeToV43(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS microsoft_accounts (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      account_id TEXT NOT NULL DEFAULT '',
      account_email TEXT NOT NULL DEFAULT '',
      account_name TEXT NOT NULL DEFAULT '',
      tenant_id TEXT NOT NULL DEFAULT '',
      access_token TEXT NOT NULL DEFAULT '',
      refresh_token TEXT NOT NULL DEFAULT '',
      scopes TEXT NOT NULL DEFAULT '',
      expires_at TEXT,
      -- 1 = a análise automática das entradas deste usuário fica ligada.
      auto_sync INTEGER NOT NULL DEFAULT 1 CHECK (auto_sync IN (0, 1)),
      connected_at ${createdAt},
      last_sync_at TEXT,
      last_error TEXT NOT NULL DEFAULT ''
    );

    -- Entradas (e-mail e Teams) já analisadas. O par origem + id da mensagem evita
    -- abrir o mesmo chamado duas vezes; o motivo é gravado quando nada é aberto.
    CREATE TABLE IF NOT EXISTS microsoft_intake_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      source TEXT NOT NULL CHECK (source IN ('email', 'teams')),
      external_id TEXT NOT NULL CHECK (length(trim(external_id)) > 0),
      sender_email TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      received_at TEXT,
      ticket_id INTEGER REFERENCES tickets(id) ON DELETE SET NULL ON UPDATE CASCADE,
      skipped_reason TEXT NOT NULL DEFAULT '',
      -- Análise da IA preparada para o modal do chamado (JSON).
      analysis TEXT NOT NULL DEFAULT '',
      created_at ${createdAt},
      UNIQUE (user_id, source, external_id)
    );

    CREATE INDEX IF NOT EXISTS idx_microsoft_intake_ticket
      ON microsoft_intake_items(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_microsoft_intake_user
      ON microsoft_intake_items(user_id, created_at DESC);
  `);

  // Chamados recebidos do Teams entram pelo canal "Teams", ao lado de E-mail.
  db.prepare(
    `INSERT OR IGNORE INTO form_options (kind, slug, name, factor, created_at)
     VALUES ('canal', 'teams', 'Teams', 1, ?)`,
  ).run(iso(new Date()));
}

/**
 * v44 — whitelist de remetentes da entrada de chamados.
 *
 * `microsoft_intake_allowlist` guarda os remetentes liberados: com alguém na
 * lista, só eles abrem chamados pela leitura do Microsoft 365; com a lista
 * vazia, todos os remetentes cadastrados continuam abrindo, como antes. O tempo
 * entre as análises automáticas fica em `app_settings` (`microsoft_analysis_minutes`).
 */
function upgradeToV44(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS microsoft_intake_allowlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_email TEXT NOT NULL CHECK (length(trim(sender_email)) > 0),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      created_by_name TEXT NOT NULL DEFAULT '',
      created_at ${createdAt}
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_microsoft_intake_allowlist_email
      ON microsoft_intake_allowlist(sender_email COLLATE NOCASE);
  `);
}

/**
 * v45 — análise da IA guardada na entrada do Microsoft 365.
 *
 * A verificação só registra as mensagens; quando o administrador/técnico pede o
 * chamado, a IA analisa a mensagem e o histórico da conversa e a análise fica
 * aqui até o modal do chamado ser enviado.
 */
function upgradeToV45(db: DatabaseSync) {
  if (!tableExists(db, "microsoft_intake_items")) return;
  if (columnExists(db, "microsoft_intake_items", "analysis")) return;
  db.exec("ALTER TABLE microsoft_intake_items ADD COLUMN analysis TEXT NOT NULL DEFAULT ''");
}

/**
 * v46 — entradas dispensadas da caixa de entrada.
 *
 * Dispensar não apaga nada: a mensagem sai da lista da caixa de entrada e passa
 * a aparecer em E-mail dispensados, de onde pode voltar. Só vale para entrada
 * ainda sem chamado.
 */
function upgradeToV46(db: DatabaseSync) {
  if (!tableExists(db, "microsoft_intake_items")) return;
  if (columnExists(db, "microsoft_intake_items", "dismissed_at")) return;
  db.exec(
    "ALTER TABLE microsoft_intake_items ADD COLUMN dismissed_at TEXT NOT NULL DEFAULT ''",
  );
}

/**
 * v47 — o modelo de e-mail "Requisição de material" passou a se chamar
 * "Requisição e Insumo". A troca vale só para o rótulo que ainda está no texto de
 * fábrica; um nome personalizado pelo administrador continua intacto.
 */
function upgradeToV47(db: DatabaseSync) {
  if (!tableExists(db, "email_types")) return;
  db.prepare(
    "UPDATE email_types SET label = ? WHERE slug = ? AND label = ?",
  ).run("Requisição e Insumo", "requisicao_material", "Requisição de material");
}

/**
 * v48 — o assunto de fábrica do modelo acompanhou o novo nome. Só o assunto que
 * ainda está no texto de fábrica muda; um assunto personalizado continua igual.
 */
/**
 * v49 — o canal antes chamado de “Telefone” passa a ser “WhatsApp”. O slug
 * continua o mesmo para os chamados e filtros antigos seguirem válidos.
 */
/**
 * v50 — pedaços do arquivo de backup enviados pela tela.
 *
 * A Vercel recusa requisições acima de 4,5 MB, então o arquivo de restauração chega em
 * pedaços de 1 MB. Eles ficam nestas duas tabelas até a restauração terminar; as tabelas
 * não entram no arquivo exportado (ver SKIP_TABLES em lib/backup.ts).
 */
/**
 * v51 — lixeira dos rascunhos: o rascunho excluído da lista do usuário recebe
 * `ticket_drafts.deleted_at` e passa para a aba Rascunhos Excluídos da Lixeira.
 */
/**
 * v53 — direção das mensagens do WhatsApp (`in` recebida, `out` enviada pelo site).
 *
 * O envio pela Cloud API não criava linha nenhuma: a tela mostrava só o que a Meta
 * entregava. Com a coluna, a mesma lista mostra a resposta enviada daqui.
 */
function upgradeToV53(db: DatabaseSync) {
  if (tableExists(db, "whatsapp_messages") && !columnExists(db, "whatsapp_messages", "direction")) {
    db.exec("ALTER TABLE whatsapp_messages ADD COLUMN direction TEXT NOT NULL DEFAULT 'in'");
  }
}

/**
 * v55 — última atividade da sessão.
 *
 * `sessions.last_seen_at` guarda o último pedido autenticado. Sem ele, a sessão só
 * terminava pelo prazo de 7 dias, e não por inatividade.
 */
function upgradeToV56(db: DatabaseSync) {
  // O id da mensagem na Meta evita gravar o mesmo evento duas vezes quando a Meta
  // reenvia a entrega do webhook. O índice único vale para os ids já gravados.
  if (
    tableExists(db, "whatsapp_messages") &&
    !columnExists(db, "whatsapp_messages", "external_id")
  ) {
    db.exec("ALTER TABLE whatsapp_messages ADD COLUMN external_id TEXT");
  }
  // Valores nulos ficam distintos no SQLite: as mensagens antigas, sem id, não colidem.
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_messages_external_id ON whatsapp_messages (external_id)",
  );

  // Falhas de envio de e-mail: quantas tentativas já foram feitas e quando foi a última.
  if (tableExists(db, "email_messages")) {
    if (!columnExists(db, "email_messages", "send_attempts")) {
      db.exec("ALTER TABLE email_messages ADD COLUMN send_attempts INTEGER NOT NULL DEFAULT 0");
    }
    if (!columnExists(db, "email_messages", "last_error_at")) {
      db.exec("ALTER TABLE email_messages ADD COLUMN last_error_at TEXT");
    }
  }

  // Histórico dos prompts e das configurações de I.A.: cada gravação guarda o texto anterior.
  db.exec(
    `CREATE TABLE IF NOT EXISTS setting_versions (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       key TEXT NOT NULL,
       value TEXT NOT NULL,
       author_id INTEGER,
       author_name TEXT NOT NULL DEFAULT '',
       created_at TEXT NOT NULL
     )`,
  );
  db.exec("CREATE INDEX IF NOT EXISTS setting_versions_key ON setting_versions (key, id)");
}

function upgradeToV55(db: DatabaseSync) {
  if (tableExists(db, "sessions") && !columnExists(db, "sessions", "last_seen_at")) {
    db.exec("ALTER TABLE sessions ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT ''");
  }
}

/**
 * v54 — caixa de saída dos e-mails e entrada pelo WhatsApp.
 *
 * `microsoft_intake_items.source` passou a aceitar `email-out` (e-mails enviados
 * pela conta, lidos da pasta de enviados) e `whatsapp` (mensagens recebidas pelo
 * webhook). O SQLite não altera um CHECK existente, então a tabela é reconstruída
 * com os mesmos dados.
 */
function upgradeToV54(db: DatabaseSync) {
  if (tableExists(db, "microsoft_intake_items")) {
    const hasAnalysis = columnExists(db, "microsoft_intake_items", "analysis");
    const hasDismissed = columnExists(db, "microsoft_intake_items", "dismissed_at");
    rebuild(
      db,
      "microsoft_intake_items",
      [
        ["id", "id"],
        ["user_id", "user_id"],
        ["source", "source"],
        ["external_id", "external_id"],
        ["sender_email", "sender_email"],
        ["subject", "subject"],
        ["received_at", "received_at"],
        ["ticket_id", "ticket_id"],
        ["skipped_reason", "skipped_reason"],
        ["analysis", hasAnalysis ? "analysis" : "''"],
        ["dismissed_at", hasDismissed ? "dismissed_at" : "''"],
        ["created_at", "created_at"],
      ],
      (name) => `CREATE TABLE ${name} (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
        source TEXT NOT NULL CHECK (source IN ('email', 'email-out', 'teams', 'whatsapp')),
        external_id TEXT NOT NULL CHECK (length(trim(external_id)) > 0),
        sender_email TEXT NOT NULL DEFAULT '',
        subject TEXT NOT NULL DEFAULT '',
        received_at TEXT,
        ticket_id INTEGER REFERENCES tickets(id) ON DELETE SET NULL ON UPDATE CASCADE,
        skipped_reason TEXT NOT NULL DEFAULT '',
        analysis TEXT NOT NULL DEFAULT '',
        created_at ${createdAt},
        dismissed_at TEXT NOT NULL DEFAULT '',
        UNIQUE (user_id, source, external_id)
      )`,
    );
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_microsoft_intake_ticket
        ON microsoft_intake_items(ticket_id);
      CREATE INDEX IF NOT EXISTS idx_microsoft_intake_user
        ON microsoft_intake_items(user_id, created_at DESC);
    `);
  }
}

/**
 * v52 — mensagens do WhatsApp entregues pelo webhook (`/api/whatsapp/webhook`).
 *
 * O token de verificação da Meta continua em `app_settings`
 * (`whatsapp_verify_token`); aqui fica só o que chegou, para a tela de
 * Administração → Configurações → WhatsApp mostrar as últimas mensagens.
 */
function upgradeToV52(db: DatabaseSync) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS whatsapp_messages (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       received_at TEXT NOT NULL,
       phone TEXT NOT NULL,
       name TEXT NOT NULL DEFAULT '',
       kind TEXT NOT NULL DEFAULT 'text',
       body TEXT NOT NULL DEFAULT ''
     )`,
  );
}

function upgradeToV51(db: DatabaseSync) {
  if (tableExists(db, "ticket_drafts") && !columnExists(db, "ticket_drafts", "deleted_at")) {
    db.exec("ALTER TABLE ticket_drafts ADD COLUMN deleted_at TEXT");
  }
}

function upgradeToV50(db: DatabaseSync) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS backup_uploads (
       id TEXT PRIMARY KEY,
       total INTEGER NOT NULL,
       created_at TEXT NOT NULL
     )`,
  );
  db.exec(
    `CREATE TABLE IF NOT EXISTS backup_upload_parts (
       upload_id TEXT NOT NULL,
       part INTEGER NOT NULL,
       data TEXT NOT NULL,
       PRIMARY KEY (upload_id, part)
     )`,
  );
}

function upgradeToV49(db: DatabaseSync) {
  if (!tableExists(db, "form_options")) return;
  db.prepare(
    "UPDATE form_options SET name = 'WhatsApp' WHERE kind = 'canal' AND slug = 'telefone' AND name = 'Telefone'",
  ).run();
}

function upgradeToV48(db: DatabaseSync) {
  if (!tableExists(db, "email_types")) return;
  db.prepare(
    "UPDATE email_types SET subject_template = ? WHERE slug = ? AND subject_template = ?",
  ).run(
    "Requisição e Insumo · {{area}}",
    "requisicao_material",
    "Requisição de material · {{area}}",
  );
}

/**
 * v42 — layout do e-mail de requisição de material.
 *
 * O modelo inicial passou a seguir o e-mail de compra da DBS: setor solicitante,
 * local de entrega, prazo, bloco ITENS SOLICITADOS com a tabela Item / Descrição /
 * Quantidade / Especificação-Marca, justificativa e assinatura com a logo. A
 * migração troca apenas o modelo que ainda está no texto de fábrica; modelos
 * personalizados pelo administrador continuam intactos.
 */
function upgradeToV42(db: DatabaseSync) {
  if (!tableExists(db, "email_types")) return;
  const row = db
    .prepare("SELECT id, body_template FROM email_types WHERE slug = ?")
    .get("requisicao_material") as { id: number; body_template: string } | undefined;
  if (!row) return;
  const body = row.body_template ?? "";
  const factory = body.includes("Solicitamos a reposição dos materiais abaixo");
  if (!factory || body.includes("SETOR SOLICITANTE")) return;
  db.prepare("UPDATE email_types SET body_template = ? WHERE id = ?").run(
    EMAIL_REQUISITION_BODY,
    row.id,
  );
}

/**
 * v41 — quadros personalizados do Painel 2.
 *
 * Cada usuário monta o próprio painel: tipo de quadro, informação exibida,
 * posição, largura e meta (usada pela faixa de progresso).
 */
function upgradeToV41(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS dashboard_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      title TEXT NOT NULL CHECK (length(trim(title)) > 0),
      kind TEXT NOT NULL
        CHECK (kind IN ('indicador', 'medidor', 'faixa', 'ranking',
                        'barras', 'linha', 'area', 'tabela')),
      metric TEXT NOT NULL CHECK (length(trim(metric)) > 0),
      position INTEGER NOT NULL DEFAULT 1 CHECK (position >= 1),
      span INTEGER NOT NULL DEFAULT 1 CHECK (span IN (1, 2, 3)),
      target INTEGER NOT NULL DEFAULT 0 CHECK (target >= 0),
      created_at ${createdAt},
      updated_at ${createdAt}
    );

    CREATE INDEX IF NOT EXISTS idx_dashboard_blocks_user
      ON dashboard_blocks(user_id, position);
  `);
}

/** v34 — novas categorias de insumo de informática (Fone e Teclado + Mouse) no CHECK. */
function upgradeToV34(db: DatabaseSync) {
  if (!tableExists(db, "print_supplies")) return;
  const has = (column: string) => columnExists(db, "print_supplies", column);
  rebuild(
    db,
    "print_supplies",
    [
      ["id", "id"],
      ["name", "trim(name)"],
      ["category", "category"],
      ["unit", "unit"],
      ["min_stock", "COALESCE(min_stock, 0)"],
      ["branch_id", has("branch_id") ? "branch_id" : "NULL"],
      ["notes", "COALESCE(notes, '')"],
      ["photo_path", has("photo_path") ? "COALESCE(photo_path, '')" : "''"],
      ["area", has("area") ? "area" : "'impressao'"],
      ["created_at", "created_at"],
    ],
    printSuppliesDdl,
  );
  createSchema(db);
}

/**
 * v32 — insumos de informática:
 * - `print_supplies.area`: separa o estoque de impressão do de informática no mesmo modelo;
 * - novas categorias de periféricos e peças de TI no catálogo;
 * - `dashboard_widgets` aceita o painel `informatica`, com layout próprio por usuário.
 */
function upgradeToV32(db: DatabaseSync) {
  if (tableExists(db, "print_supplies")) {
    const has = (column: string) => columnExists(db, "print_supplies", column);
    rebuild(
      db,
      "print_supplies",
      [
        ["id", "id"],
        ["name", "trim(name)"],
        ["category", "category"],
        ["unit", "unit"],
        ["min_stock", "COALESCE(min_stock, 0)"],
        ["branch_id", has("branch_id") ? "branch_id" : "NULL"],
        ["notes", "COALESCE(notes, '')"],
        ["photo_path", has("photo_path") ? "COALESCE(photo_path, '')" : "''"],
        ["area", has("area") ? "area" : "'impressao'"],
        ["created_at", "created_at"],
      ],
      printSuppliesDdl,
    );
  }

  if (tableExists(db, "dashboard_widgets")) {
    rebuild(
      db,
      "dashboard_widgets",
      [
        ["user_id", "user_id"],
        ["scope", "scope"],
        ["widget_key", "widget_key"],
        ["position", "position"],
        ["visible", "COALESCE(visible, 1)"],
      ],
      dashboardWidgetsDdl,
    );
  }

  createSchema(db);
}

/**
 * v31 — usuário em até duas filiais:
 * - `user_branches`: filiais do usuário (a principal continua em `users.branch_id`);
 * - vínculos existentes migrados a partir de `users.branch_id`.
 */
function upgradeToV31(db: DatabaseSync) {
  if (!tableExists(db, "users")) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_branches (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE ON UPDATE CASCADE,
      PRIMARY KEY (user_id, branch_id)
    );
    CREATE INDEX IF NOT EXISTS idx_user_branches_branch ON user_branches(branch_id);
  `);
  db.exec(`
    INSERT OR IGNORE INTO user_branches (user_id, branch_id)
       SELECT id, branch_id FROM users WHERE branch_id IS NOT NULL
  `);
}

/**
 * v23 — filial em equipamentos e insumos:
 * - `equipment.branch_id`: filial do item do inventário (inclui as impressoras);
 * - `print_supplies.branch_id`: filial onde o insumo fica estocado;
 * - cidades e filiais iniciais: Manaus/AM (MAO - Hines e MAO - Distrito) e Curitiba/PR (CWB - Administrativo).
 */
function upgradeToV23(db: DatabaseSync) {
  if (tableExists(db, "equipment") && !columnExists(db, "equipment", "branch_id")) {
    db.exec(
      "ALTER TABLE equipment ADD COLUMN branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }
  if (tableExists(db, "print_supplies") && !columnExists(db, "print_supplies", "branch_id")) {
    db.exec(
      "ALTER TABLE print_supplies ADD COLUMN branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE",
    );
  }

  seedCitiesAndBranches(db);
}

/** Cidades e filiais iniciais, cadastradas uma única vez por instalação. */
function seedCitiesAndBranches(db: DatabaseSync) {
  const initial: Array<{ city: string; state: string; branches: string[] }> = [
    { city: "Manaus", state: "AM", branches: ["MAO - Hines", "MAO - Distrito"] },
    { city: "Curitiba", state: "PR", branches: ["CWB - Administrativo"] },
  ];

  const now = iso(new Date());
  const insertCity = db.prepare(
    "INSERT OR IGNORE INTO cities (name, state, notes, created_at) VALUES (?, ?, '', ?)",
  );
  const findCity = db.prepare("SELECT id FROM cities WHERE lower(name) = lower(?)");
  const insertBranch = db.prepare(
    "INSERT OR IGNORE INTO branches (city_id, name, notes, created_at) VALUES (?, ?, '', ?)",
  );

  for (const entry of initial) {
    insertCity.run(entry.city, entry.state, now);
    const row = findCity.get(entry.city) as { id: number } | undefined;
    if (!row) continue;
    for (const name of entry.branches) insertBranch.run(row.id, name, now);
  }
}

function dashboardWidgetsDdl(name: string) {
  return `CREATE TABLE ${name} (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
    scope TEXT NOT NULL DEFAULT 'principal'
      CHECK (scope IN ('principal', 'chamados', 'equipamentos', 'insumos', 'informatica')),
    widget_key TEXT NOT NULL CHECK (length(trim(widget_key)) > 0),
    position INTEGER NOT NULL CHECK (position >= 1),
    visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
    PRIMARY KEY (user_id, scope, widget_key)
  )`;
}

function printMovementsDdl(name: string) {
  return `CREATE TABLE ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supply_id INTEGER NOT NULL REFERENCES print_supplies(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    printer_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL ON UPDATE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('entrada', 'saida')),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    notes TEXT NOT NULL DEFAULT '',
    reversed_at TEXT,
    reversed_by_id INTEGER,
    reversal_of_id INTEGER,
    created_at ${createdAt}
  )`;
}

function equipmentDdl(name: string) {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
    category TEXT NOT NULL DEFAULT 'outro'
      CHECK (category IN ('computador', 'smartphone', 'monitor', 'rede', 'impressora', 'outro')),
    printer_kind TEXT NOT NULL DEFAULT ''
      CHECK (printer_kind IN ('', 'toner', 'tinta', 'termica')),
    asset_tag TEXT NOT NULL DEFAULT '',
    photo_path TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'outro'
      CHECK (type IN ('notebook', 'desktop', 'monitor', 'impressora', 'celular', 'servidor', 'periferico', 'outro', 'componentes', 'equipamento_apoio', 'cftv_seguranca', 'energia', 'armazenamento', 'rede', 'monitores', 'perifericos')),
    brand TEXT NOT NULL DEFAULT '',
    model TEXT NOT NULL DEFAULT '',
    serial TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL ON UPDATE CASCADE,
    branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE,
    status TEXT NOT NULL DEFAULT 'livre'
      CHECK (status IN ('livre', 'em_uso', 'manutencao', 'defeito', 'descartado')),
    processor TEXT NOT NULL DEFAULT '',
    cpu_frequency TEXT NOT NULL DEFAULT '',
    generation TEXT NOT NULL DEFAULT '',
    ram TEXT NOT NULL DEFAULT '',
    ram_type TEXT NOT NULL DEFAULT '',
    storage_type TEXT NOT NULL DEFAULT '',
    storage_gb TEXT NOT NULL DEFAULT '',
    phone_number TEXT NOT NULL DEFAULT '',
    contact_email TEXT NOT NULL DEFAULT '',
    imei1 TEXT NOT NULL DEFAULT '',
    imei2 TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at ${createdAt}
  )`;
}

function printSuppliesDdl(name: string) {
  return `CREATE TABLE ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
    model TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL
      CHECK (category IN ('toner', 'tinta', 'drum', 'papel', 'etiqueta', 'ribbon',
                          'mouse', 'teclado', 'teclado_mouse', 'cabo', 'fone',
                          'memoria', 'armazenamento',
                          'fonte', 'adaptador', 'webcam', 'headset', 'outro')),
    unit TEXT NOT NULL DEFAULT 'unidade'
      CHECK (unit IN ('unidade', 'caixa', 'pacote', 'rolo', 'resma')),
    min_stock INTEGER NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
    branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE,
    notes TEXT NOT NULL DEFAULT '',
    photo_path TEXT NOT NULL DEFAULT '',
    -- Estoque de impressão (padrão), informática ou outra área cadastrada em supply_areas.
    area TEXT NOT NULL DEFAULT 'impressao'
      REFERENCES supply_areas(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
    created_at ${createdAt}
  )`;
}

/* ------------------------------------------------------------------ *
 * Reconstrução das tabelas legadas
 * ------------------------------------------------------------------ */

function tableExists(db: DatabaseSync, table: string): boolean {
  return Boolean(
    db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table),
  );
}

function columnExists(db: DatabaseSync, table: string, column: string): boolean {
  if (!tableExists(db, table)) return false;
  return (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).some(
    (item) => item.name === column,
  );
}

/** Cria a tabela final com sufixo, copia as colunas indicadas e troca pela original. */
function rebuild(
  db: DatabaseSync,
  table: string,
  target: Array<[column: string, expression: string]>,
  ddl: (name: string) => string,
) {
  if (!tableExists(db, table)) {
    db.exec(ddl(table));
    return;
  }

  const temporary = `${table}__rebuilt`;
  db.exec(`DROP TABLE IF EXISTS ${temporary}`);
  db.exec(ddl(temporary));

  const columns = target.map(([column]) => column).join(", ");
  const values = target.map(([, expression]) => expression).join(", ");
  db.exec(`INSERT INTO ${temporary} (${columns}) SELECT ${values} FROM ${table}`);
  db.exec(`DROP TABLE ${table}`);
  db.exec(`ALTER TABLE ${temporary} RENAME TO ${table}`);
}

function rebuildUsers(db: DatabaseSync) {
  const has = (column: string) => columnExists(db, "users", column);
  rebuild(
    db,
    "users",
    [
      ["id", "id"],
      ["name", "trim(name)"],
      [
        "login",
        has("login")
          ? "COALESCE(NULLIF(lower(trim(login)), ''), lower(substr(email, 1, instr(email, '@') - 1)))"
          : "lower(substr(email, 1, instr(email, '@') - 1))",
      ],
      ["email", "lower(trim(email))"],
      ["sector_id", has("sector_id") ? "sector_id" : "NULL"],
      ["password_hash", "password_hash"],
      ["role", "role"],
      ["is_primary", has("is_primary") ? "COALESCE(is_primary, 0)" : "0"],
      ["team_id", "team_id"],
      ["active", "COALESCE(active, 1)"],
      ["created_at", "created_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
      login TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(login)) >= 3),
      email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (instr(email, '@') > 1),
      sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL ON UPDATE CASCADE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'solicitante' CHECK (role IN ('admin', 'agente', 'solicitante')),
      is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL ON UPDATE CASCADE,
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
      created_at ${createdAt},
      CHECK (is_primary = 0 OR role = 'admin')
    )`,
  );
}

function rebuildTeams(db: DatabaseSync) {
  rebuild(
    db,
    "teams",
    [
      ["id", "id"],
      ["name", "trim(name)"],
      ["description", "COALESCE(description, '')"],
      ["response_minutes", "COALESCE(response_minutes, 60)"],
      ["resolution_minutes", "COALESCE(resolution_minutes, 480)"],
      ["created_at", "created_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      description TEXT NOT NULL DEFAULT '',
      response_minutes INTEGER NOT NULL DEFAULT 60 CHECK (response_minutes > 0),
      resolution_minutes INTEGER NOT NULL DEFAULT 480 CHECK (resolution_minutes > 0),
      created_at ${createdAt}
    )`,
  );
}

function rebuildSectors(db: DatabaseSync) {
  rebuild(
    db,
    "sectors",
    [
      ["id", "id"],
      ["name", "trim(name)"],
      ["notes", "COALESCE(notes, '')"],
      ["created_at", "created_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      notes TEXT NOT NULL DEFAULT '',
      created_at ${createdAt}
    )`,
  );
}

function rebuildCategories(db: DatabaseSync) {
  rebuild(
    db,
    "categories",
    [
      ["id", "id"],
      ["name", "trim(name)"],
      ["team_id", "team_id"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) >= 2),
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL ON UPDATE CASCADE
    )`,
  );
}

function rebuildFormOptions(db: DatabaseSync) {
  rebuild(
    db,
    "form_options",
    [
      ["id", "id"],
      ["kind", "kind"],
      ["slug", "lower(trim(slug))"],
      ["name", "trim(name)"],
      ["factor", "COALESCE(factor, 1)"],
      ["created_at", "created_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL CHECK (kind IN ('canal', 'prioridade')),
      slug TEXT NOT NULL CHECK (length(trim(slug)) > 0),
      name TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) >= 1),
      factor REAL NOT NULL DEFAULT 1 CHECK (factor > 0),
      created_at ${createdAt},
      UNIQUE (kind, slug),
      UNIQUE (kind, name)
    )`,
  );
}

function rebuildEquipment(db: DatabaseSync) {
  rebuild(
    db,
    "equipment",
    [
      ["id", "id"],
      ["name", "trim(name)"],
      ["asset_tag", "trim(COALESCE(asset_tag, ''))"],
      ["type", "type"],
      ["brand", "COALESCE(brand, '')"],
      ["model", "COALESCE(model, '')"],
      ["serial", "COALESCE(serial, '')"],
      ["location", "COALESCE(location, '')"],
      ["user_id", "user_id"],
      ["status", "status"],
      ["notes", "COALESCE(notes, '')"],
      ["created_at", "created_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
      asset_tag TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'outro' CHECK (type IN ('notebook', 'desktop', 'monitor', 'impressora', 'celular', 'servidor', 'periferico', 'outro', 'componentes', 'equipamento_apoio', 'cftv_seguranca', 'energia', 'armazenamento', 'rede', 'monitores', 'perifericos')),
      brand TEXT NOT NULL DEFAULT '',
      model TEXT NOT NULL DEFAULT '',
      serial TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      status TEXT NOT NULL DEFAULT 'em_uso' CHECK (status IN ('em_uso', 'estoque', 'manutencao', 'descartado')),
      notes TEXT NOT NULL DEFAULT '',
      created_at ${createdAt}
    )`,
  );
}

function rebuildTickets(db: DatabaseSync) {
  const has = (column: string) => columnExists(db, "tickets", column);
  rebuild(
    db,
    "tickets",
    [
      ["id", "id"],
      ["subject", "trim(subject)"],
      ["description", "description"],
      ["status", "status"],
      ["priority", "priority"],
      ["priority_kind", "'prioridade'"],
      ["channel", "channel"],
      ["channel_kind", "'canal'"],
      ["requester_id", "requester_id"],
      ["assignee_id", "assignee_id"],
      ["team_id", "team_id"],
      ["category_id", "category_id"],
      ["equipment_id", has("equipment_id") ? "equipment_id" : "NULL"],
      ["sector_id", has("sector_id") ? "sector_id" : "NULL"],
      ["created_at", "created_at"],
      ["updated_at", "updated_at"],
      ["first_response_at", "first_response_at"],
      ["resolved_at", "resolved_at"],
      ["closed_at", "closed_at"],
      ["due_response_at", "due_response_at"],
      ["due_resolution_at", "due_resolution_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject TEXT NOT NULL CHECK (length(trim(subject)) >= 5),
      description TEXT NOT NULL CHECK (length(trim(description)) >= 10),
      status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'em_andamento', 'aguardando', 'resolvido', 'excluido', 'cancelado')),
      priority TEXT NOT NULL DEFAULT 'media' CHECK (length(trim(priority)) > 0),
      priority_kind TEXT NOT NULL DEFAULT 'prioridade' CHECK (priority_kind = 'prioridade'),
      channel TEXT NOT NULL DEFAULT 'portal' CHECK (length(trim(channel)) > 0),
      channel_kind TEXT NOT NULL DEFAULT 'canal' CHECK (channel_kind = 'canal'),
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL ON UPDATE CASCADE,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL ON UPDATE CASCADE,
      equipment_id INTEGER REFERENCES equipment(id) ON DELETE SET NULL ON UPDATE CASCADE,
      sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL ON UPDATE CASCADE,
      branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE,
      created_at ${createdAt},
      updated_at ${createdAt},
      first_response_at TEXT,
      resolved_at TEXT,
      closed_at TEXT,
      due_response_at TEXT,
      due_resolution_at TEXT,
      CHECK (closed_at IS NULL OR resolved_at IS NOT NULL),
      FOREIGN KEY (priority_kind, priority) REFERENCES form_options(kind, slug) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (channel_kind, channel) REFERENCES form_options(kind, slug) ON UPDATE CASCADE ON DELETE RESTRICT
    )`,
  );
}

function rebuildFormFields(db: DatabaseSync) {
  rebuild(
    db,
    "form_fields",
    [
      ["id", "id"],
      ["field_key", "field_key"],
      ["label", "trim(label)"],
      ["field_type", "field_type"],
      ["placeholder", "COALESCE(placeholder, '')"],
      ["required", "COALESCE(required, 0)"],
      ["width", "width"],
      ["position", "COALESCE(position, 0)"],
      ["visible", "COALESCE(visible, 1)"],
      ["system", "COALESCE(system, 0)"],
      ["created_at", "created_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      field_key TEXT NOT NULL UNIQUE CHECK (length(trim(field_key)) > 0),
      label TEXT NOT NULL CHECK (length(trim(label)) >= 2),
      field_type TEXT NOT NULL DEFAULT 'text' CHECK (field_type IN ('text', 'textarea', 'select', 'number', 'date')),
      placeholder TEXT NOT NULL DEFAULT '',
      required INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0, 1)),
      width TEXT NOT NULL DEFAULT 'full' CHECK (width IN ('full', 'half')),
      position INTEGER NOT NULL DEFAULT 0,
      visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
      system INTEGER NOT NULL DEFAULT 0 CHECK (system IN (0, 1)),
      created_at ${createdAt}
    )`,
  );
}

function rebuildTicketMessages(db: DatabaseSync) {
  rebuild(
    db,
    "ticket_messages",
    [
      ["id", "id"],
      ["ticket_id", "ticket_id"],
      ["author_id", "author_id"],
      ["body", "body"],
      ["internal", "COALESCE(internal, 0)"],
      ["created_at", "created_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      body TEXT NOT NULL CHECK (length(trim(body)) > 0),
      internal INTEGER NOT NULL DEFAULT 0 CHECK (internal IN (0, 1)),
      created_at ${createdAt}
    )`,
  );
}

function rebuildTicketEvents(db: DatabaseSync) {
  rebuild(
    db,
    "ticket_events",
    [
      ["id", "id"],
      ["ticket_id", "ticket_id"],
      ["actor_id", "actor_id"],
      ["kind", "kind"],
      ["detail", "COALESCE(detail, '')"],
      ["created_at", "created_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE ON UPDATE CASCADE,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('criado', 'alteracao', 'atribuicao', 'resposta', 'nota_interna')),
      detail TEXT NOT NULL DEFAULT '',
      created_at ${createdAt}
    )`,
  );
}

function rebuildSessions(db: DatabaseSync) {
  rebuild(
    db,
    "sessions",
    [
      ["token", "token"],
      ["user_id", "user_id"],
      ["expires_at", "expires_at"],
    ],
    (name) => `CREATE TABLE ${name} (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      expires_at TEXT NOT NULL
    )`,
  );
}

/* ------------------------------------------------------------------ *
 * Normalização de dados legados
 * ------------------------------------------------------------------ */

/** Ajusta valores fora do domínio antes de as constraints entrarem em vigor. */
function normalizeLegacyData(db: DatabaseSync) {
  const fix = (sql: string, label: string) => {
    const result = db.prepare(sql).run();
    if (result.changes > 0) console.warn(`[migração] ${label}: ${result.changes} linha(s) ajustada(s)`);
  };

  fix(
    "UPDATE users SET role = 'solicitante' WHERE role NOT IN ('admin','agente','solicitante')",
    "papéis inválidos",
  );
  fix(
    "UPDATE users SET active = 1 WHERE active NOT IN (0, 1)",
    "usuários com active inválido",
  );
  fix(
    "UPDATE users SET email = lower(trim(email))",
    "e-mails normalizados",
  );
  fix(
    "UPDATE tickets SET status = 'excluido' WHERE status = 'fechado'",
    "status fechado renomeado para excluído",
  );
  fix(
    "UPDATE tickets SET status = 'aberto' WHERE status NOT IN ('aberto','em_andamento','aguardando','resolvido','excluido')",
    "status de chamado inválidos",
  );
  fix(
    "UPDATE equipment SET type = 'outro' WHERE type NOT IN ('notebook','desktop','monitor','impressora','celular','servidor','periferico','outro','componentes','equipamento_apoio','cftv_seguranca','energia','armazenamento','rede','monitores','perifericos')",
    "tipos de equipamento inválidos",
  );
  fix(
    "UPDATE equipment SET status = 'em_uso' WHERE status NOT IN ('em_uso','estoque','manutencao','descartado')",
    "situações de equipamento inválidas",
  );
  fix(
    "UPDATE form_fields SET field_type = 'text' WHERE field_type NOT IN ('text','textarea','select','number','date')",
    "tipos de campo inválidos",
  );
  fix(
    "UPDATE form_fields SET width = 'full' WHERE width NOT IN ('full','half')",
    "larguras de campo inválidas",
  );
  fix(
    "UPDATE ticket_events SET kind = 'alteracao' WHERE kind NOT IN ('criado','alteracao','atribuicao','resposta','nota_interna')",
    "eventos com tipo inválido",
  );

  // Patrimônio é único quando preenchido; duplicatas antigas ganham sufixo antes do índice.
  const duplicatedTags = db.prepare(
    `SELECT id, asset_tag FROM equipment
      WHERE trim(COALESCE(asset_tag, '')) <> ''
        AND asset_tag IN (
          SELECT asset_tag FROM equipment WHERE trim(COALESCE(asset_tag, '')) <> ''
           GROUP BY lower(trim(asset_tag)) HAVING COUNT(*) > 1
        )
      ORDER BY id`,
  ).all() as Array<{ id: number; asset_tag: string }>;
  const seenTags = new Set<string>();
  const renameTag = db.prepare("UPDATE equipment SET asset_tag = ? WHERE id = ?");
  for (const item of duplicatedTags) {
    const normalized = item.asset_tag.trim().toLowerCase();
    if (!seenTags.has(normalized)) {
      seenTags.add(normalized);
      continue;
    }
    let suffix = 2;
    while (seenTags.has(`${normalized}-${suffix}`)) suffix += 1;
    const next = `${item.asset_tag.trim()}-${suffix}`;
    seenTags.add(`${normalized}-${suffix}`);
    renameTag.run(next, item.id);
  }

  // Garante que todo slug usado em chamados exista no cadastro (FK composta).
  const now = new Date().toISOString();
  const insert = db.prepare(
    "INSERT OR IGNORE INTO form_options (kind, slug, name, factor, created_at) VALUES (?, ?, ?, 1, ?)",
  );
  const missing = (kind: "canal" | "prioridade", column: string) =>
    db.prepare(
      `SELECT DISTINCT lower(trim(${column})) AS slug FROM tickets
        WHERE trim(${column}) <> ''
          AND NOT EXISTS (
            SELECT 1 FROM form_options o WHERE o.kind = ? AND o.slug = lower(trim(${column}))
          )`,
    ).all(kind) as Array<{ slug: string }>;

  for (const item of missing("prioridade", "priority")) insert.run("prioridade", item.slug, item.slug, now);
  for (const item of missing("canal", "channel")) insert.run("canal", item.slug, item.slug, now);
}

function readLegacyFieldOptions(db: DatabaseSync): Array<{ fieldId: number; values: string[] }> {
  if (!columnExists(db, "form_fields", "options")) return [];
  return (
    db.prepare("SELECT id, options FROM form_fields WHERE trim(options) <> ''").all() as Array<{
      id: number;
      options: string;
    }>
  ).map((row) => ({
    fieldId: row.id,
    values: row.options
      .split(/[\n;]+/)
      .map((value) => value.trim())
      .filter(Boolean),
  }));
}

function readLegacyDashboardPrefs(
  db: DatabaseSync,
): Array<{ userId: number; layout: Array<{ key: string; visible?: boolean }> }> {
  if (!tableExists(db, "dashboard_prefs")) return [];
  const rows = db.prepare("SELECT user_id, layout FROM dashboard_prefs").all() as Array<{
    user_id: number;
    layout: string;
  }>;
  return rows.flatMap((row) => {
    try {
      const parsed = JSON.parse(row.layout) as unknown;
      return Array.isArray(parsed) ? [{ userId: row.user_id, layout: parsed }] : [];
    } catch {
      return [];
    }
  });
}

/**
 * Bancos antigos guardavam o setor como texto livre em users.department.
 * Cada valor distinto vira um setor do cadastro e o usuário passa a apontar para ele.
 */
function migrateDepartmentsToSectors(db: DatabaseSync) {
  const rows = db
    .prepare(
      "SELECT DISTINCT department FROM users WHERE department IS NOT NULL AND trim(department) != '' AND sector_id IS NULL",
    )
    .all() as Array<{ department: string }>;
  if (!rows.length) return;

  const now = iso(new Date());
  const insert = db.prepare("INSERT OR IGNORE INTO sectors (name, notes, created_at) VALUES (?, '', ?)");
  const link = db.prepare(
    "UPDATE users SET sector_id = (SELECT id FROM sectors WHERE name = ? COLLATE NOCASE) WHERE department = ?",
  );
  for (const row of rows) {
    insert.run(row.department.trim(), now);
    link.run(row.department.trim(), row.department);
  }
}

/** Usuários antigos entram pelo prefixo do e-mail (admin@empresa.com → admin), com sufixo se repetir. */
function backfillLogins(db: DatabaseSync) {
  const pending = db
    .prepare("SELECT id, email FROM users WHERE login IS NULL OR login = ''")
    .all() as Array<{ id: number; email: string }>;
  if (!pending.length) return;

  const taken = new Set(
    (
      db.prepare("SELECT login FROM users WHERE login IS NOT NULL AND login != ''").all() as Array<{
        login: string;
      }>
    ).map((row) => row.login.toLowerCase()),
  );

  const update = db.prepare("UPDATE users SET login = ? WHERE id = ?");
  for (const user of pending) {
    const base =
      user.email
        .split("@")[0]
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, "") || `usuario${user.id}`;
    let candidate = base;
    let suffix = 1;
    while (taken.has(candidate)) candidate = `${base}${++suffix}`;
    taken.add(candidate);
    update.run(candidate, user.id);
  }
}

/**
 * O administrador primário é a conta que acompanha o sistema: ele não troca nome, login
 * nem papel e nunca fica vinculado a uma fila. Bancos antigos elegem o primeiro admin.
 */
function ensurePrimaryAdmin(db: DatabaseSync) {
  if (!tableExists(db, "users")) return;

  const primary = db
    .prepare("SELECT COUNT(*) AS total FROM users WHERE is_primary = 1")
    .get() as { total: number };

  if (primary.total === 0) {
    const candidate = db
      .prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")
      .get() as { id: number } | undefined;
    if (candidate) db.prepare("UPDATE users SET is_primary = 1 WHERE id = ?").run(candidate.id);
  }

  // Administradores não atuam em fila de atendimento.
  db.exec("UPDATE users SET team_id = NULL WHERE role = 'admin'");
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function iso(date: Date): string {
  return date.toISOString();
}

/* ------------------------------------------------------------------ *
 * Dados iniciais
 * ------------------------------------------------------------------ */

/**
 * Áreas do estoque de insumos. A requisição de material lê esta lista em cascata;
 * uma área nova (ex.: escritório) entra como um registro, sem migração de schema.
 * Só é criada a lista inicial: áreas inativadas pelo administrador não voltam.
 */
function seedSupplyAreas(db: DatabaseSync) {
  const row = db.prepare("SELECT COUNT(*) AS total FROM supply_areas").get() as { total: number };
  if (row.total > 0) return;

  const now = iso(new Date());
  const insert = db.prepare(
    "INSERT OR IGNORE INTO supply_areas (slug, label, noun, position, active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
  );
  insert.run("impressao", "Insumos de impressão", "impressão", 1, now);
  insert.run("informatica", "Insumos de informática", "informática", 2, now);
}

/**
 * Corpo inicial da requisição de material: o layout do e-mail de compra da DBS,
 * com setor, local de entrega, prazo, tabela de itens, justificativa e assinatura.
 * A linha com `{{itens}}` é a linha-modelo da tabela: cada item vira uma linha com
 * número, descrição, quantidade e a unidade em Especificação/Marca.
 */
const EMAIL_REQUISITION_BODY = [
  "<p>Prezados,</p>",
  "<p>Solicito, por gentileza, o atendimento da demanda de compra abaixo:</p>",
  "<p><strong>SETOR SOLICITANTE:</strong> {{setor}}</p>",
  "<p><strong>LOCAL DE ENTREGA:</strong> {{local}}</p>",
  "<p><strong>PRAZO/NECESSIDADE:</strong> {{prazo}}</p>",
  "<p><strong>ITENS SOLICITADOS:</strong></p>",
  `<table style="border-collapse:collapse;width:100%;max-width:680px">`,
  "<thead><tr>",
  `<th style="border:1px solid #94a3b8;padding:6px 8px;background:#f1f5f9;font-size:12px;font-weight:600;width:19%;text-align:center">Item</th>`,
  `<th style="border:1px solid #94a3b8;padding:6px 8px;background:#f1f5f9;font-size:12px;font-weight:600;width:26.5%;text-align:left">Descrição</th>`,
  `<th style="border:1px solid #94a3b8;padding:6px 8px;background:#f1f5f9;font-size:12px;font-weight:600;width:22%;text-align:center">Quantidade</th>`,
  `<th style="border:1px solid #94a3b8;padding:6px 8px;background:#f1f5f9;font-size:12px;font-weight:600;width:23%;text-align:left">Especificação/Marca</th>`,
  "</tr></thead>",
  "<tbody><tr>",
  `<td style="border:1px solid #94a3b8;padding:6px 8px;font-size:13px;text-align:center;white-space:nowrap">{{itens}}</td>`,
  `<td style="border:1px solid #94a3b8;padding:6px 8px;font-size:13px"></td>`,
  `<td style="border:1px solid #94a3b8;padding:6px 8px;font-size:13px;text-align:center;white-space:nowrap"></td>`,
  `<td style="border:1px solid #94a3b8;padding:6px 8px;font-size:13px"></td>`,
  "</tr></tbody></table>",
  "<p>Quando aplicável, favor considerar as especificações, marcas ou características indicadas para garantir que a cotação atenda a necessidade do setor.</p>",
  "<p><strong>Justificativa:</strong> Reposição de {{area_min}} para atendimento às demandas operacionais do setor de {{setor}}.</p>",
  "<p>Caso seja necessário algum esclarecimento adicional para o prosseguimento da solicitação, permanecemos à disposição.</p>",
  "<p>Atenciosamente,</p>",
  `<p><img src="cid:dbs-logo" alt="DBS Grupo" width="150" style="width:150px;height:auto;display:block;margin:8px 0" /></p>`,
  "<p><strong>{{solicitante}}</strong><br />TI · DBS Group<br />{{remetente_email}}</p>",
].join("");

const EMAIL_TYPE_SEEDS: Array<{
  slug: string;
  label: string;
  description: string;
  subject: string;
  body: string;
}> = [
  {
    slug: "requisicao_material",
    label: "Requisição e Insumo",
    description:
      "Solicita a reposição de insumos de impressão ou de informática, com a lista de itens e quantidades.",
    subject: "Requisição e Insumo · {{area}}",
    body: EMAIL_REQUISITION_BODY,
  },
];

/** Tipos de e-mail iniciais, criados uma única vez (a lista é extensível pelo banco). */
function seedEmailTypes(db: DatabaseSync) {
  if (!tableExists(db, "email_types")) return;
  const row = db.prepare("SELECT COUNT(*) AS total FROM email_types").get() as { total: number };
  if (row.total > 0) return;

  const now = iso(new Date());
  const insert = db.prepare(
    `INSERT OR IGNORE INTO email_types
       (slug, label, description, subject_template, body_template, position, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
  );
  EMAIL_TYPE_SEEDS.forEach((item, index) =>
    insert.run(item.slug, item.label, item.description, item.subject, item.body, index + 1, now),
  );
}

function seedSectors(db: DatabaseSync) {
  const row = db.prepare("SELECT COUNT(*) AS total FROM sectors").get() as { total: number };
  if (row.total > 0) return;

  const now = iso(new Date());
  const insert = db.prepare("INSERT INTO sectors (name, notes, created_at) VALUES (?, '', ?)");
  for (const name of ["Administrativo", "Comercial", "Financeiro", "Operações", "RH", "TI"]) {
    insert.run(name, now);
  }
}

/**
 * Itens iniciais do formulário de chamado. Só são criados quando a tabela está vazia,
 * para que itens excluídos pelo administrador não voltem.
 */
function seedFormOptions(db: DatabaseSync) {
  const row = db.prepare("SELECT COUNT(*) AS total FROM form_options").get() as { total: number };
  if (row.total > 0) return;

  const now = iso(new Date());
  const insert = db.prepare(
    "INSERT INTO form_options (kind, slug, name, factor, created_at) VALUES (?, ?, ?, ?, ?)",
  );

  const channels: Array<[string, string]> = [
    ["portal", "Site"],
    ["telefone", "WhatsApp"],
    ["email", "E-mail"],
    ["presencial", "Presencial"],
  ];
  for (const [slug, name] of channels) insert.run("canal", slug, name, 1, now);

  const priorities: Array<[string, string, number]> = [
    ["critica", "Crítica", 0.25],
    ["alta", "Alta", 0.5],
    ["media", "Média", 1],
    ["baixa", "Baixa", 2],
  ];
  for (const [slug, name, factor] of priorities) insert.run("prioridade", slug, name, factor, now);
}

/**
 * Campos iniciais do formulário de chamado. Só são criados quando a tabela está vazia,
 * para que campos removidos ou reordenados pelo administrador não voltem ao padrão.
 */
function seedFormFields(db: DatabaseSync) {
  const row = db
    .prepare("SELECT COUNT(*) AS total FROM form_fields WHERE scope = 'chamado'")
    .get() as { total: number };
  if (row.total > 0) return;

  const now = iso(new Date());
  const insert = db.prepare(
    `INSERT INTO form_fields (scope, field_key, label, field_type, placeholder, required, width, position, visible, system, created_at)
     VALUES ('chamado', ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
  );

  // A descrição fecha o formulário: ela já é a primeira mensagem do chamado.
  const fields: Array<[string, string, string, string, boolean, "full" | "half"]> = [
    ["subject", "Assunto", "text", "Ex.: Notebook não conecta ao Wi-Fi", true, "full"],
    ["category_id", "Categoria", "select", "", false, "half"],
    ["priority", "Prioridade", "select", "", true, "half"],
    ["requester_id", "Solicitante", "select", "", false, "half"],
    ["team_id", "Fila", "select", "", false, "half"],
    ["channel", "Canal", "select", "", true, "half"],
    ["sector_id", "Setor", "select", "", false, "half"],
    ["equipment_id", "Equipamento relacionado (opcional)", "select", "", false, "half"],
    [
      "description",
      "Descrição",
      "textarea",
      "O que aconteceu, desde quando, qual equipamento/sistema e o que já foi tentado.",
      true,
      "full",
    ],
  ];

  fields.forEach(([key, label, type, placeholder, required, width], index) => {
    insert.run(key, label, type, placeholder, required ? 1 : 0, width, index, now);
  });
}

/**
 * Base inicial: filas, categorias e um único administrador primário, sem fila.
 * Não cria chamados nem usuários de exemplo — a equipe cadastra os seus.
 */
function seed(db: DatabaseSync) {
  seedSupplyAreas(db);
  seedEmailTypes(db);
  seedFormOptions(db);
  seedSectors(db);
  seedFormFields(db);

  const row = db.prepare("SELECT COUNT(*) AS total FROM users").get() as { total: number };
  if (row.total > 0) return;

  const now = iso(new Date());

  const insertTeam = db.prepare(
    "INSERT INTO teams (name, description, response_minutes, resolution_minutes, created_at) VALUES (?, ?, ?, ?, ?)",
  );
  insertTeam.run("Infraestrutura", "Rede, servidores e estações de trabalho", 30, 240, now);
  insertTeam.run("Suporte Nível 1", "Primeiro atendimento, dúvidas e acessos", 60, 480, now);
  insertTeam.run("Sistemas", "ERP, e-mail corporativo e aplicações internas", 60, 1440, now);

  const insertCategory = db.prepare(
    "INSERT OR IGNORE INTO categories (name, team_id) VALUES (?, NULL)",
  );
  for (const name of TICKET_CATEGORY_NAMES) insertCategory.run(name);

  db.prepare(
    `INSERT INTO users (name, login, email, sector_id, password_hash, role, is_primary, team_id, active, created_at)
     VALUES (?, ?, ?, (SELECT id FROM sectors WHERE name = 'TI'), ?, 'admin', 1, NULL, 1, ?)`,
  ).run("Administrador", "admin", "admin@empresa.com", hashPassword("admin123"), now);
}
