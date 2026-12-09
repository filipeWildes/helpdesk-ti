import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { Card } from "./ui";

export interface NoticeAlert {
  key: string;
  tone?: "info" | "warning" | "danger" | "purple";
  icon?: IconName;
  title: ReactNode;
  description?: ReactNode;
  href?: string;
  actionLabel?: string;
}

const TONES: Record<"info" | "warning" | "danger" | "purple", string> = {
  info: "bg-indigo-50 text-indigo-700 ring-indigo-100",
  warning: "bg-amber-50 text-amber-700 ring-amber-100",
  danger: "bg-rose-50 text-rose-700 ring-rose-100",
  purple: "bg-violet-50 text-violet-700 ring-violet-100",
};

function NoticeRow({ alert }: { alert: NoticeAlert }) {
  return (
    <li data-alert-row className="flex items-start gap-2.5 px-4 py-2">
      <span
        className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ring-1 ring-inset ${
          TONES[alert.tone ?? "info"]
        }`}
      >
        <Icon name={alert.icon ?? "alerta"} className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[13px] font-semibold text-slate-900">
          {alert.title}
          {alert.href ? (
            <Link
              href={alert.href}
              className="ml-2 inline-flex items-center gap-1 align-baseline text-[11px] font-semibold text-indigo-600 transition hover:text-indigo-500"
            >
              {alert.actionLabel ?? "Ver detalhes"}
              <span aria-hidden>→</span>
            </Link>
          ) : null}
        </p>
        {alert.description ? (
          <p className="mt-0.5 text-xs text-slate-600">{alert.description}</p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Quadro de avisos do painel principal: concentra em um único quadro todos os
 * alertas do sistema (chamados não lidos, equipamentos, insumos e novas
 * mensagens), no lugar das faixas coloridas que apareciam no topo das telas.
 * Os avisos não podem ser dispensados: ficam no quadro enquanto a situação
 * existir, e o contorno amarelo/vermelho pisca conforme a quantidade.
 */
export function NoticeBoard({
  alerts,
  className = "",
}: {
  alerts: NoticeAlert[];
  className?: string;
}) {
  // O contorno acompanha a quantidade de avisos: verde fixo sem avisos, amarelo
  // escuro piscando com 1 ou 2 e vermelho piscando com 3 ou mais.
  const tone = alerts.length === 0 ? "ok" : alerts.length <= 2 ? "attention" : "urgent";
  return (
    <Card className={`notice-board notice-board-${tone} overflow-hidden p-0 ${className}`}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <span className="grid h-6 w-6 place-items-center rounded-lg bg-indigo-50 text-indigo-600">
            <Icon name="alerta" className="h-3.5 w-3.5" />
          </span>
          Quadro de avisos
        </h2>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            tone === "ok"
              ? "bg-emerald-50 text-emerald-700"
              : tone === "attention"
                ? "bg-amber-100 text-amber-800"
                : "bg-rose-100 text-rose-700"
          }`}
        >
          {alerts.length} {alerts.length === 1 ? "aviso" : "avisos"}
        </span>
      </div>

      {alerts.length ? (
        <ul className="notice-board-list divide-y divide-slate-100">
          {alerts.map((alert) => (
            <NoticeRow key={alert.key} alert={alert} />
          ))}
        </ul>
      ) : (
        <div className="notice-board-list grid place-content-center px-4 py-4 text-center">
          <p className="text-sm font-semibold text-slate-700">Nenhum aviso no momento</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Chamados não lidos, equipamentos em manutenção, insumos abaixo do mínimo e novas
            mensagens aparecem aqui.
          </p>
        </div>
      )}
    </Card>
  );
}
