"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Tamanho de cada pedaço enviado ao servidor (1 MB de texto). */
const PART_BYTES = 1024 * 1024;

type Status = { kind: "ok" | "erro"; text: string } | null;

async function errorText(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    // Resposta sem JSON: usa o código HTTP abaixo.
  }
  return `Falha no envio (HTTP ${response.status}).`;
}

/**
 * Restauração do backup em pedaços: a Vercel recusa requisições acima de 4,5 MB, então o
 * arquivo é dividido no navegador e remontado no servidor antes de restaurar.
 */
export function BackupRestore() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<Status>(null);

  async function send() {
    const file = inputRef.current?.files?.[0];
    if (!file || !confirmed || busy) return;
    setBusy(true);
    setStatus(null);
    setProgress(0);
    try {
      const text = await file.text();
      const total = Math.max(1, Math.ceil(text.length / PART_BYTES));
      const uploadId = crypto.randomUUID();
      for (let part = 0; part < total; part += 1) {
        const data = text.slice(part * PART_BYTES, (part + 1) * PART_BYTES);
        const response = await fetch("/api/admin/backup/import/chunk", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ uploadId, part, total, data }),
        });
        if (!response.ok) throw new Error(await errorText(response));
        setProgress(Math.round(((part + 1) / total) * 90));
      }
      const response = await fetch("/api/admin/backup/import/finish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ uploadId }),
      });
      if (!response.ok) throw new Error(await errorText(response));
      const result = (await response.json()) as { uploads: number };
      setProgress(100);
      setStatus({
        kind: "ok",
        text: `Backup restaurado. ${result.uploads} arquivo(s) de imagem/vídeo recuperados.`,
      });
      if (inputRef.current) inputRef.current.value = "";
      setConfirmed(false);
      router.refresh();
    } catch (error) {
      setStatus({
        kind: "erro",
        text: error instanceof Error ? error.message : "Não foi possível restaurar o backup.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {busy ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-2xl">
            <span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
            <p className="mt-4 text-sm font-semibold text-slate-900">
              Restaurando o banco de dados…
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Não feche esta janela. O arquivo é enviado em pedaços e o banco é substituído no
              fim.
            </p>
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-indigo-500 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-1 text-xs font-medium tabular-nums text-slate-600">{progress}%</p>
          </div>
        </div>
      ) : null}
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="backup">
          Arquivo de backup (.json)
        </label>
        <input
          id="backup"
          ref={inputRef}
          type="file"
          required
          accept=".json,application/json"
          disabled={busy}
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-indigo-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 file:transition hover:file:bg-indigo-100 hover:file:text-indigo-800 disabled:opacity-60"
        />
      </div>
      <label className="flex items-start gap-2 text-xs text-slate-600">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          disabled={busy}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        Entendo que esta ação substitui os dados atuais e não pode ser desfeita pelo sistema.
      </label>
      <button
        type="submit"
        disabled={busy || !confirmed}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? `Enviando… ${progress}%` : "Restaurar banco e arquivos"}
      </button>
      {busy ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full bg-indigo-500 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      ) : null}
      {status ? (
        <p
          className={
            status.kind === "ok"
              ? "text-xs font-medium text-emerald-700"
              : "text-xs font-medium text-rose-700"
          }
        >
          {status.text}
        </p>
      ) : null}
      <p className="text-xs text-slate-500">
        O arquivo vai em pedaços de 1 MB, então o tamanho do backup não é limitado pela Vercel.
      </p>
    </form>
  );
}
