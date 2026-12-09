import fs from "node:fs";
import path from "node:path";
import { requireAdmin } from "@/lib/auth";
import { dataDirectory, databaseFile, getDb } from "@/lib/db";
import { Card, PageHeader, buttonPrimary, buttonSecondary, inputClass, labelClass } from "@/components/ui";
import { Icon } from "@/components/icons";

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
  const db = getDb();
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
  const dbSize = fs.existsSync(databaseFile()) ? fs.statSync(databaseFile()).size : 0;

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
            O arquivo exportado é um JSON com o banco SQLite completo — incluindo o histórico de
            logs (`activity_logs`) — e todos os uploads codificados.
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
              ["Tamanho do banco em disco", `${(dbSize / 1024 / 1024).toFixed(2)} MB`],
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
            O backup inclui também os arquivos de `data/uploads`.
          </p>
        </Card>

        <Card className="flex h-full flex-col p-4">
          <h2 className="text-sm font-semibold text-slate-900">Restaurar backup</h2>
          <p className="mt-1 text-xs text-slate-500">
            Use apenas um arquivo exportado por este sistema. A restauração substitui o banco e os
            uploads atuais, inclusive usuários e chamados.
          </p>
          <form
            action="/api/admin/backup/import"
            method="post"
            encType="multipart/form-data"
            className="mt-3 space-y-3"
          >
            <div>
              <label className={labelClass} htmlFor="backup">
                Arquivo de backup (.json)
              </label>
              <input
                id="backup"
                name="backup"
                type="file"
                required
                accept=".json,application/json"
                className={`${inputClass} file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-indigo-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 file:transition hover:file:bg-indigo-100 hover:file:text-indigo-800`}
              />
            </div>
            <label className="flex items-start gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                required
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Entendo que esta ação substitui os dados atuais e não pode ser desfeita pelo sistema.
            </label>
            <button type="submit" className={buttonSecondary}>
              <Icon name="check" className="h-4 w-4" />
              Restaurar banco e arquivos
            </button>
          </form>

          <div className="mt-3 border-t border-slate-100 pt-3">
            <a href="/api/admin/backup/export" className={`${buttonPrimary} w-full`} download>
              <Icon name="relatorio" className="h-4 w-4" />
              Exportar backup completo
            </a>
            <p className="mt-2 text-xs text-slate-500">
              Baixa um JSON com o banco, o log geral e os uploads atuais.
            </p>
          </div>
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
