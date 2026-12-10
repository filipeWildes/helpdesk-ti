import fs from "node:fs";
import path from "node:path";
import { requireAdmin } from "@/lib/auth";
import {
  dataDirectory,
  databaseOrigin,
  getDb,
  schemaVersion as readSchemaVersion,
} from "@/lib/db";
import {
  blobStoreId as readBlobStoreId,
  blobStoreUrl,
  blobToken,
  connectionSource,
  displayUrl,
  maskSecret,
  tursoToken,
  tursoUrl,
} from "@/lib/db-connection";
import {
  clearDatabaseConnectionAction,
  saveDatabaseConnectionAction,
  testDatabaseConnectionAction,
} from "@/lib/controllers/db-connection";
import { Card, PageHeader, buttonPrimary, buttonSecondary, inputClass, labelClass } from "@/components/ui";
import { Icon } from "@/components/icons";
import { BackupRestore } from "@/components/backup-restore";

/** Tamanho em MB/KB, com duas casas decimais. */
function formatSize(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

/** Tamanho do banco em uso: páginas × tamanho da página no SQLite/libSQL. */
function databaseSize(): number | null {
  try {
    const db = getDb();
    const pages = db.prepare("PRAGMA page_count").get() as { page_count?: number } | undefined;
    const size = db.prepare("PRAGMA page_size").get() as { page_size?: number } | undefined;
    const total = Number(pages?.page_count ?? 0) * Number(size?.page_size ?? 0);
    return total > 0 ? total : null;
  } catch {
    return null;
  }
}

/** Soma dos arquivos no Vercel Blob; `null` quando não há token ou a leitura falha. */
async function blobStoreSize(): Promise<number | null> {
  const token = blobToken();
  if (!token) return null;
  try {
    const { list } = await import("@vercel/blob");
    let total = 0;
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await list({ token, cursor, limit: 1000 });
      for (const blob of page.blobs) total += blob.size;
      cursor = page.cursor ?? undefined;
      pages += 1;
    } while (cursor && pages < 20);
    return total;
  } catch {
    return null;
  }
}

export default async function BackupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const error = typeof params.erro === "string" ? params.erro : null;
  const restored = params.restaurado === "1";
  const files = typeof params.arquivos === "string" ? params.arquivos : "0";
  const ok = typeof params.ok === "string" ? params.ok : "";
  const teste = typeof params.teste === "string" ? params.teste : "";
  const motivo = typeof params.motivo === "string" ? params.motivo : "";
  const detalhe = typeof params.detalhe === "string" ? params.detalhe : "";
  const testMs = typeof params.ms === "string" ? params.ms : "";
  const source = connectionSource();
  const url = tursoUrl();
  const token = tursoToken();
  const blob = blobToken();
  const blobUrl = blobStoreUrl();
  const blobStore = readBlobStoreId();
  const db = getDb();
  const schemaVersion = readSchemaVersion(db);
  const counts = {
    users: (db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n,
    tickets: (db.prepare("SELECT COUNT(*) AS n FROM tickets").get() as { n: number }).n,
    equipment: (db.prepare("SELECT COUNT(*) AS n FROM equipment").get() as { n: number }).n,
    supplies: (db.prepare("SELECT COUNT(*) AS n FROM print_supplies").get() as { n: number }).n,
    attachments: (db.prepare("SELECT COUNT(*) AS n FROM ticket_attachments").get() as { n: number }).n,
    logs: (db.prepare("SELECT COUNT(*) AS n FROM activity_logs").get() as { n: number }).n,
  };
  const uploadsDir = path.join(dataDirectory(), "uploads");
  const uploadFiles = fs.existsSync(uploadsDir)
    ? fs.readdirSync(uploadsDir).filter((name) => !name.startsWith(".")).length
    : 0;
  const tursoConfigured = Boolean(url && token);
  const blobConfigured = Boolean(blob && (blobUrl || blobStore));
  const tursoSize = databaseOrigin() === "turso" ? databaseSize() : null;
  const blobSize = await blobStoreSize();

  return (
    <>
      <PageHeader
        title="Banco de dados"
        subtitle="Exporte ou restaure o sistema completo, incluindo banco, histórico de logs, fotos, prints e vídeos anexados."
      />

      {restored ? (
        <div className="alert-inline alert-inline-success">
          Backup restaurado com sucesso. {files} arquivo(s) de imagem/vídeo foram recuperados.
        </div>
      ) : null}
      {ok === "conexao" ? (
        <div className="alert-inline alert-inline-success">
          Credenciais salvas. O token não é exibido de novo; para trocar, digite outro.
        </div>
      ) : null}
      {ok === "conexao-vazia" ? (
        <div className="alert-inline alert-inline-info">
          Preencha ao menos um campo para salvar.
        </div>
      ) : null}
      {ok === "conexao-removida" ? (
        <div className="alert-inline alert-inline-info">
          Credenciais salvas pela tela apagadas. As variáveis de ambiente continuam valendo.
        </div>
      ) : null}
      {teste === "ok" ? (
        <div className="alert-inline alert-inline-success">
          {detalhe || "Conexão feita."}{testMs ? ` Tempo: ${testMs} ms.` : ""}
        </div>
      ) : null}
      {teste === "erro" ? (
        <div className="alert-inline alert-inline-error">{motivo || "Não foi possível conectar."}</div>
      ) : null}
      {error === "url" ? (
        <div className="alert-inline alert-inline-error">
          Endereço do Turso inválido. Use o formato <code>libsql://nome-usuario.turso.io</code>.
        </div>
      ) : null}
      {error === "blob-url" ? (
        <div className="alert-inline alert-inline-error">
          Endereço do Blob Store inválido. Use o formato{" "}
          <code>https://xxxx.public.blob.vercel-storage.com</code>.
        </div>
      ) : null}
      {error === "blob-store" ? (
        <div className="alert-inline alert-inline-error">
          Identificador do Blob Store inválido. Ele começa com <code>store_</code>.
        </div>
      ) : null}

      {error ? (
        <div className="alert-inline alert-inline-error">
          {error === "arquivo"
            ? "Selecione um arquivo de backup."
            : error === "tamanho"
              ? "O arquivo ultrapassa o limite de 150 MB."
              : "Não foi possível restaurar este backup. O banco atual foi preservado."}
        </div>
      ) : null}

      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <Card className="h-full p-4">
          <h2 className="text-sm font-semibold text-slate-900">Conteúdo do banco atual</h2>
          <p className="mt-1 text-xs text-slate-500">
            O arquivo exportado é um JSON com as tabelas do banco — incluindo o histórico de
            logs (`activity_logs`) — e os arquivos enviados codificados. Funciona igual no banco
            em arquivo e no banco na nuvem.
          </p>
          <dl className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
            {[
              ["Usuários", counts.users],
              ["Chamados", counts.tickets],
              ["Equipamentos", counts.equipment],
              ["Insumos", counts.supplies],
              ["Eventos no log", counts.logs],
              ["Anexos no banco", counts.attachments],
              ["Arquivos de imagem/vídeo", uploadFiles],
              ["Tamanho do banco (Turso)", formatSize(tursoSize)],
              ["Tamanho do banco (Vercel Blob)", formatSize(blobSize)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 px-1 py-1.5">
                <dt className="truncate text-xs text-slate-600">{label}</dt>
                <dd className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            O tamanho do banco (Turso) só aparece quando a conexão da nuvem está ativa. O do
            Vercel Blob depende do token de gravação.
          </p>
        </Card>

        <Card className="flex h-full flex-col p-4">
          <h2 className="text-sm font-semibold text-slate-900">Restaurar backup</h2>
          <p className="mt-1 text-xs text-slate-500">
            Use apenas um arquivo exportado por este sistema. A restauração substitui os dados
            atuais, inclusive usuários e chamados. Os arquivos enviados só voltam se estiverem
            dentro do backup.
          </p>
          <BackupRestore />

          <form
            action="/api/admin/backup/export"
            method="get"
            className="mt-3 border-t border-slate-100 pt-3"
          >
            <label className="flex items-start gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                name="arquivos"
                value="1"
                defaultChecked={databaseOrigin() === "local"}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Incluir fotos, prints e vídeos no arquivo. Desmarcado, o backup fica pequeno e
              leva só o banco.
            </label>
            <button type="submit" className={`${buttonPrimary} mt-3 w-full`}>
              <Icon name="relatorio" className="h-4 w-4" />
              Exportar backup
            </button>
          </form>
        </Card>
      </div>

      <div id="conexao" className="mt-3 grid items-stretch gap-3 lg:grid-cols-2">
        <Card className="flex h-full flex-col p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900">Turso</h2>
              <p className="mt-1 text-xs text-slate-500">
                Endereço e token do banco libSQL usado na Vercel. Ficam fora do banco, no
                arquivo <code>data/db-connection.json</code>.
              </p>
            </div>
            <span
              className={`inline-flex h-7 min-w-24 shrink-0 items-center justify-center rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                tursoConfigured
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                  : "bg-slate-100 text-slate-500 ring-slate-200"
              }`}
            >
              {tursoConfigured ? "Configurado" : "Não configurado"}
            </span>
          </div>

          <dl className="mt-3 divide-y divide-slate-100 border-y border-slate-100 text-xs">
            <div className="flex items-center justify-between gap-3 px-1 py-1.5">
              <dt className="text-slate-600">Banco em uso agora</dt>
              <dd className="shrink-0 font-semibold text-slate-900">
                {databaseOrigin() === "turso" ? "Turso (nuvem)" : "SQLite local"} (schema{" "}
                {schemaVersion})
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-1 py-1.5">
              <dt className="text-slate-600">Endereço salvo</dt>
              <dd className="min-w-0 truncate font-mono text-[11px] text-slate-900">
                {displayUrl(url) || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-1 py-1.5">
              <dt className="text-slate-600">Origem do endereço</dt>
              <dd className="shrink-0 font-semibold capitalize text-slate-900">
                {source.url === "nenhuma" ? "—" : source.url}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-1 py-1.5">
              <dt className="text-slate-600">Token</dt>
              <dd className="shrink-0 font-mono text-[11px] text-slate-900">
                {token ? `${maskSecret(token)} (${source.token})` : "—"}
              </dd>
            </div>
          </dl>

          <form className="mt-3 flex-1 space-y-3">
            <div>
              <label className={labelClass} htmlFor="db_url">
                URL do banco (libsql://…)
              </label>
              <input
                id="db_url"
                name="db_url"
                defaultValue={url}
                placeholder="libsql://helpdesk-ti-usuario.turso.io"
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="db_token">
                Token de acesso
              </label>
              <input
                id="db_token"
                name="db_token"
                type="password"
                autoComplete="off"
                placeholder={token ? "Token salvo — digite outro para trocar" : "Cole o token do Turso"}
                className={`${inputClass} font-mono text-xs`}
              />
              <p className="mt-1 text-xs text-slate-500">
                Gere com <code>turso db tokens create &lt;banco&gt;</code>. O token não volta
                na tela.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
              {url || token || blob || blobUrl || blobStore ? (
                <button
                  type="submit"
                  formAction={clearDatabaseConnectionAction}
                  className={`${buttonSecondary} mr-auto`}
                >
                  <Icon name="excluir" className="h-4 w-4" />
                  Remover
                </button>
              ) : null}
              <button type="submit" formAction={testDatabaseConnectionAction} className={buttonSecondary}>
                <Icon name="olho" className="h-4 w-4" />
                Testar conexão
              </button>
              <button type="submit" formAction={saveDatabaseConnectionAction} className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar
              </button>
            </div>
          </form>
        </Card>

        <Card className="flex h-full flex-col p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900">Vercel Blob</h2>
              <p className="mt-1 text-xs text-slate-500">
                Guarda as fotos, os prints e os vídeos anexados. O token começa com{" "}
                <code>vercel_blob_rw_</code> e fica fora do banco.
              </p>
            </div>
            <span
              className={`inline-flex h-7 min-w-24 shrink-0 items-center justify-center rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                blobConfigured
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                  : "bg-slate-100 text-slate-500 ring-slate-200"
              }`}
            >
              {blobConfigured ? "Configurado" : "Não configurado"}
            </span>
          </div>

          <dl className="mt-3 divide-y divide-slate-100 border-y border-slate-100 text-xs">
            <div className="flex items-center justify-between gap-3 px-1 py-1.5">
              <dt className="text-slate-600">Endereço do Blob Store</dt>
              <dd className="min-w-0 truncate font-mono text-[11px] text-slate-900">
                {displayUrl(blobUrl) || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-1 py-1.5">
              <dt className="text-slate-600">Blob Store</dt>
              <dd className="min-w-0 truncate font-mono text-[11px] text-slate-900">
                {blobStore || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-1 py-1.5">
              <dt className="text-slate-600">Token de gravação (envio de arquivos)</dt>
              <dd className="shrink-0">
                <span
                  className={`inline-flex h-7 min-w-24 items-center justify-center rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                    blob
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : "bg-amber-50 text-amber-700 ring-amber-200"
                  }`}
                >
                  {blob ? "Configurado" : "Pendente"}
                </span>
              </dd>
            </div>
          </dl>

          <form className="mt-3 flex-1 space-y-3">
            <div>
              <label className={labelClass} htmlFor="blob_url">
                Endereço do Blob Store (arquivos)
              </label>
              <input
                id="blob_url"
                name="blob_url"
                defaultValue={blobUrl}
                placeholder="https://xxxx.public.blob.vercel-storage.com"
                className={`${inputClass} font-mono text-xs`}
              />
              <p className="mt-1 text-xs text-slate-500">
                É o domínio público que a Vercel mostra no Blob Store. Não envia arquivo;
                só confirma o destino das fotos e anexos.
              </p>
            </div>
            <div>
              <label className={labelClass} htmlFor="blob_store_id">
                Identificador do Blob Store
              </label>
              <input
                id="blob_store_id"
                name="blob_store_id"
                defaultValue={blobStore}
                placeholder="store_xxxxxxxxxxxx"
                className={`${inputClass} font-mono text-xs`}
              />
              <p className="mt-1 text-xs text-slate-500">
                É o nome do Blob Store no painel da Vercel. Não é segredo e não envia
                arquivo: serve só para conferir qual loja está conectada.
              </p>
            </div>
            <div>
              <label className={labelClass} htmlFor="blob_token">
                Token de gravação do Vercel Blob
              </label>
              <input
                id="blob_token"
                name="blob_token"
                type="password"
                autoComplete="off"
                placeholder={blob ? `Salvo: ${maskSecret(blob)}` : "vercel_blob_rw_…"}
                className={`${inputClass} font-mono text-xs`}
              />
              <p className="mt-1 text-xs text-slate-500">
                Começa com <code>vercel_blob_rw_</code>. Sem ele o envio de arquivos para a
                nuvem não funciona. Situação:{" "}
                {blob ? `salvo (${source.blob})` : "ainda não informado"}.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <button type="submit" formAction={saveDatabaseConnectionAction} className={buttonPrimary}>
                <Icon name="check" className="h-4 w-4" />
                Salvar
              </button>
            </div>
          </form>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Status dos serviços</h2>
          <p className="mt-1 text-xs text-slate-500">
            Situação das duas contas da nuvem usadas pelo sistema aberto na Vercel.
          </p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-sm font-semibold text-slate-800">Turso</dt>
                <dd
                  className={`inline-flex h-7 min-w-24 items-center justify-center rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                    tursoConfigured
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : "bg-amber-50 text-amber-700 ring-amber-200"
                  }`}
                >
                  {tursoConfigured ? "Configurado" : "Pendente"}
                </dd>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Banco: {databaseOrigin() === "turso" ? "Turso (nuvem)" : "SQLite local"} · schema{" "}
                {schemaVersion} · {formatSize(tursoSize)}.
              </p>
              
            </div>
            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-sm font-semibold text-slate-800">Vercel Blob</dt>
                <dd
                  className={`inline-flex h-7 min-w-24 items-center justify-center rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                    blob
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : "bg-amber-50 text-amber-700 ring-amber-200"
                  }`}
                >
                  {blob ? "Token salvo" : "Sem token"}
                </dd>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {blobUrl ? displayUrl(blobUrl) : "Endereço não informado"} ·{" "}
                {formatSize(blobSize)} em arquivos.
              </p>
              
            </div>
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            Na Vercel, o Blob Store injeta <code>BLOB_READ_WRITE_TOKEN</code> e o Turso injeta{" "}
            <code>TURSO_DATABASE_URL</code> e <code>TURSO_AUTH_TOKEN</code>. Na máquina local,
            rode <code>vercel env pull .env.local</code> para usar as mesmas credenciais.
          </p>
        </Card>
      </div>

      <Card className="mt-3 p-4">
        <h2 className="text-sm font-semibold text-slate-900">Como funciona</h2>
        <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
          <li>• A exportação faz um checkpoint do WAL e salva o banco inteiro, com o log geral.</li>
          <li>• A importação restaura o banco e confere se o histórico de logs está presente.</li>
          <li>• Fotos de usuários/equipamentos/insumos, prints e vídeos vão junto no mesmo arquivo.</li>
          <li>• O arquivo restaurado é validado antes de substituir o banco atual.</li>
          <li>• Depois de restaurar, faça login novamente se a sessão não existir no backup.</li>
        </ul>
      </Card>
    </>
  );
}
