import type { ReactNode } from "react";
import { AlertActionLink } from "./alert-action-link";
import { AlertBanner } from "./ui";
import type { IconName } from "./icons";

export interface PanelAlert {
  key: string;
  tone?: "info" | "warning" | "danger";
  icon?: IconName;
  title: ReactNode;
  description?: ReactNode;
  href?: string;
  actionLabel?: string;
}

/** Uma faixa de alerta, reutilizada também no editor de layout do painel. */
export function PanelAlertItem({ alert }: { alert: PanelAlert }) {
  return (
    <AlertBanner
      tone={alert.tone ?? "warning"}
      icon={alert.icon ?? "alerta"}
      title={alert.title}
      description={alert.description}
      dismissKey={alert.key}
      action={
        alert.href ? (
          <AlertActionLink
            href={alert.href}
            alertKey={alert.key}
            className="rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-red-700 shadow-sm transition hover:bg-red-50"
          >
            {alert.actionLabel ?? "Ver detalhes"}
          </AlertActionLink>
        ) : undefined
      }
    />
  );
}

/** Faixas de alerta padronizadas, sempre exibidas acima do resumo/dashboard. */
export function PanelAlerts({
  alerts,
  className = "",
}: {
  alerts: PanelAlert[];
  className?: string;
}) {
  if (!alerts.length) return null;

  return (
    <div className={`space-y-3 ${className}`}>
      {alerts.map((alert) => (
        <PanelAlertItem key={alert.key} alert={alert} />
      ))}
    </div>
  );
}
