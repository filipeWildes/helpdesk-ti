import type { ReactNode } from "react";
import { Card, cellTag } from "./ui";

/**
 * Quadro **Status do serviço**, igual nas telas de configuração: uma lista
 * compacta com as colunas **Nome**, **Descrição do serviço** e **Status**. Cada
 * tela passa as próprias linhas; o desenho fica aqui. Os botões ficam fora da
 * lista, no rodapé alinhado à direita (`footer`).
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
  /** Botões da linha, na coluna Ações (teste, ativar/desativar). */
  action?: ReactNode;
};

export function ServiceStatus({
  title = "Status do serviço",
  description,
  items,
  summary,
  showDescription = true,
  note,
  footer,
  className = "p-4 lg:col-span-2",
}: {
  /** Título do quadro. O padrão é “Status do serviço”. */
  title?: string;
  description: string;
  items: ServiceStatusItem[];
  /** Bloco compacto abaixo da lista (ex.: prioridades por serviço). */
  summary?: ReactNode;
  /** Sem a coluna “Descrição do serviço”, quando ela é redundante na tela. */
  showDescription?: boolean;
  note?: string;
  /** Botões do quadro, fora da lista e alinhados à direita. */
  footer?: ReactNode;
  className?: string;
}) {
  // A coluna Ações só entra quando alguma linha tem botões.
  const hasActions = items.some((item) => Boolean(item.action));

  return (
    <Card className={`flex flex-col ${className}`}>
      <h2 className="font-bold text-slate-900">{title}</h2>
      <p className="mt-1 text-xs text-slate-500">{description}</p>

      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0">
            <thead className="bg-white">
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className={showDescription ? "px-3 py-2" : "w-full px-3 py-2"}>Nome</th>
                {showDescription ? (
                  <th className="w-full px-3 py-2">Descrição do serviço</th>
                ) : null}
                <th className="px-3 py-2">Status</th>
                {hasActions ? <th className="px-3 py-2 text-right">Ações</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {items.map((item) => (
                <tr key={item.name} className="align-middle hover:bg-slate-50">
                  <td
                    className={`whitespace-nowrap px-3 py-2 text-sm font-medium text-slate-800 ${
                      showDescription ? "" : "w-full"
                    }`}
                  >
                    {item.name}
                  </td>
                  {showDescription ? (
                    <td className="px-3 py-2 text-xs text-slate-600">{item.description}</td>
                  ) : null}
                  <td className="whitespace-nowrap px-3 py-2">
                    {/* Largura fixa: todas as caixas de status da coluna ficam do mesmo tamanho. */}
                    <span
                      title={item.status}
                      className={`${cellTag} w-40 ${TONES[item.tone ?? "ok"]}`}
                    >
                      <span className="min-w-0 truncate">{item.status}</span>
                    </span>
                  </td>
                  {hasActions ? (
                    <td className="whitespace-nowrap px-3 py-2">
                      <div className="flex flex-nowrap items-center justify-end gap-1">
                        {item.action}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {summary}

      {note ? <p className="mt-3 text-xs text-slate-500">{note}</p> : null}

      {/* `mt-auto`: o rodapé fica no fundo da caixa, mesmo com a lista mais curta. */}
      {footer ? (
        <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-3">{footer}</div>
      ) : null}
    </Card>
  );
}
