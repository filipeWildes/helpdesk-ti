import { restorePromptVersionAction } from "@/lib/controllers/settings";
import { listSettingVersions } from "@/lib/settings";
import { Icon } from "./icons";

/** Data e hora curtas de uma versão guardada. */
function versionDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toLocaleDateString("pt-BR")} ${date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

/** Primeira linha do texto anterior, para reconhecer a versão sem abrir tudo. */
function versionPreview(value: string): string {
  const first = value.split("\n").map((line) => line.trim()).find(Boolean) ?? "";
  return first.length > 120 ? `${first.slice(0, 120)}…` : first;
}

/**
 * Histórico de versões de um prompt, abaixo do campo de edição.
 *
 * Cada gravação guarda o texto que estava valendo antes. O botão devolve a versão
 * escolhida ao prompt; o texto atual entra no histórico antes da troca, então a
 * volta também pode ser desfeita.
 */
export function PromptHistory({
  settingKey,
  back,
}: {
  /** Chave do prompt em `app_settings`. */
  settingKey: string;
  /** Tela para onde voltar depois de restaurar. */
  back: string;
}) {
  const versions = listSettingVersions(settingKey, 5);
  if (!versions.length) return null;

  return (
    <details className="mt-4 border border-slate-200 bg-slate-50 p-3">
      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-600">
        Histórico de versões ({versions.length})
      </summary>
      <p className="mt-2 text-xs text-slate-500">
        O texto anterior de cada gravação fica guardado aqui. As últimas 30 versões são mantidas.
      </p>
      <ul className="mt-3 space-y-2">
        {versions.map((version) => (
          <li
            key={version.id}
            className="flex flex-wrap items-start justify-between gap-2 border border-slate-200 bg-white px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-700">
                {versionDate(version.created_at)}
                {version.author_name ? ` · ${version.author_name}` : ""}
              </p>
              <p className="mt-1 break-words text-xs text-slate-500">{versionPreview(version.value)}</p>
            </div>
            <form action={restorePromptVersionAction}>
              <input type="hidden" name="key" value={settingKey} />
              <input type="hidden" name="version" value={version.id} />
              <input type="hidden" name="back" value={back} />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Icon name="seta" className="h-3.5 w-3.5" />
                Voltar a esta versão
              </button>
            </form>
          </li>
        ))}
      </ul>
    </details>
  );
}
