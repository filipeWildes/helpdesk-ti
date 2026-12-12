import type { ReactNode } from "react";
import { Card, cellTag } from "./ui";

/**
 * Quadro **Status do serviço**, igual nas telas de configuração: uma lista com
 * nome, descrição do serviço e o selo de situação. Cada tela passa as próprias
 * linhas; o desenho fica aqui. A coluna **Ações** só aparece quando alguma linha
 * traz um botão.
 */
export type ServiceStatusTone = "ok" | "warn" | "off" | "error";

const TONES: Record<ServiceStatusTone, string> = {
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warn: "bg-amber-50 text-amber-700 ring-amber-200",
  off: "bg-slate-100 text-slate-600 ring-slate-200",
  error: "bg-rose-50 text-rose-700 ring-rose-200",
};

export type ServiceStatusItem = {
  name: string;
  description: string;
  status: string;
  tone?: ServiceStatusTone;
  action?: ReactNode;
};

export function ServiceStatus({
  title = "Status do serviço",
  description,
  items,
  note,
  className = "p-4 lg:col-span-2",
  layout = "table",
}: {
  /** Título do quadro. O padrão é “Status do serviço”. */
  title?: string;
  description: string;
  items: ServiceStatusItem[];
  note?: string;
  className?: string;
  /**
   * `table` usa as colunas Nome, Descrição, Status e Ações. `stacked` empilha o
   * nome, a descrição e o selo na mesma linha, para quadros estreitos que ficam
   * lado a lado.
   */
  layout?: "table" | "stacked";
}) {
  const hasActions = items.some((item) => item.action);

  return (
    <Card className={className}>
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <p className="mt-1 text-xs text-slate-500">{description}</p>

      {layout === "stacked" ? (
        <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {items.map((item) => (
            <div key={item.name} className="px-3 py-2.5 hover:bg-slate-50">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-medium text-slate-800">{item.name}</p>
                <span className={`${cellTag} shrink-0 ${TONES[item.tone ?? "ok"]}`}>
                  {item.status}
                </span>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-600">{item.description}</p>
              {item.action ? (
                <div className="mt-2 flex flex-wrap justify-end">{item.action}</div>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
        <div className="table-scroll overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0">
            <thead className="bg-white">
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2">Nome</th>
                <th className="w-full px-4 py-2">Descrição do serviço</th>
                <th className="px-4 py-2">Status</th>
                {hasActions ? <th className="px-4 py-2 text-right">Ações</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {items.map((item) => (
                <tr key={item.name} className="align-middle hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-2 font-medium text-slate-800">
                    {item.name}
                  </td>
                  <td className="px-4 py-2 text-xs text-slate-600">{item.description}</td>
                  <td className="whitespace-nowrap px-4 py-2">
                    <span className={`${cellTag} ${TONES[item.tone ?? "ok"]}`}>{item.status}</span>
                  </td>
                  {hasActions ? (
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      {item.action ?? <span className="text-xs text-slate-400">—</span>}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {note ? <p className="mt-3 text-xs text-slate-500">{note}</p> : null}
    </Card>
  );
}
