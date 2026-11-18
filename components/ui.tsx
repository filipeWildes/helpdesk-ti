import type { ReactNode } from "react";
import Link from "next/link";
import { DismissAlertButton } from "./dismiss-alert";
import { Icon, type IconName } from "./icons";
import type { Role, TicketStatus } from "@/lib/types";
import { ROLE_LABELS, STATUS_LABELS } from "@/lib/types";
import type { SlaState } from "@/lib/sla";

const badgeBase =
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap";

const statusStyles: Record<TicketStatus, string> = {
  aberto: "bg-sky-50 text-sky-700 ring-sky-200",
  em_andamento: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  aguardando: "bg-amber-50 text-amber-700 ring-amber-200",
  resolvido: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  fechado: "bg-slate-100 text-slate-600 ring-slate-200",
  cancelado: "bg-rose-50 text-rose-700 ring-rose-200",
};

const slaStyles: Record<SlaState, string> = {
  met: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  breached: "bg-rose-50 text-rose-700 ring-rose-200",
  risk: "bg-amber-50 text-amber-700 ring-amber-200",
  pending: "bg-slate-100 text-slate-600 ring-slate-200",
  none: "bg-slate-100 text-slate-500 ring-slate-200",
};

const roleStyles: Record<Role, string> = {
  admin: "bg-violet-50 text-violet-700 ring-violet-200",
  agente: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  solicitante: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <span className={`${badgeBase} ${statusStyles[status]}`}>{STATUS_LABELS[status]}</span>;
}

export function SlaBadge({ state, label }: { state: SlaState; label: string }) {
  return <span className={`${badgeBase} ${slaStyles[state]}`}>{label}</span>;
}

export function RoleBadge({ role }: { role: Role }) {
  return <span className={`${badgeBase} ${roleStyles[role]}`}>{ROLE_LABELS[role]}</span>;
}

export function Card({
  children,
  className = "",
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-200/50 ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "slate",
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: IconName;
  tone?: "slate" | "sky" | "rose" | "amber" | "emerald" | "indigo";
  /** Quando informado, o quadro abre a lista já filtrada com esses números. */
  href?: string;
}) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100 text-slate-600",
    sky: "bg-sky-100 text-sky-700",
    rose: "bg-rose-100 text-rose-700",
    amber: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    indigo: "bg-indigo-100 text-indigo-700",
  };

  const card = (
    <Card
      className={`flex h-full flex-col p-5 ${
        href
          ? "transition group-hover:border-indigo-300 group-hover:shadow-md group-hover:shadow-indigo-100"
          : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
          {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
        </div>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${tones[tone]}`}>
          <Icon name={icon} />
        </span>
      </div>
      {href ? (
        <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
          Ver lista
          <Icon name="seta" className="h-3.5 w-3.5" />
        </span>
      ) : null}
    </Card>
  );

  if (!href) return card;
  return (
    <Link href={href} className="group block h-full">
      {card}
    </Link>
  );
}

export function AlertBanner({
  tone = "info",
  icon = "alerta",
  title,
  description,
  action,
  className = "",
  dismissKey,
  variant = "alert",
}: {
  tone?: "info" | "warning" | "danger";
  icon?: IconName;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  dismissKey?: string;
  /** "alert" mantém o vermelho padrão; "info" usa a faixa informativa indigo. */
  variant?: "alert" | "info";
}) {
  // Todas as faixas de alerta são vermelhas, independentemente do tom original.
  const tones =
    variant === "info"
      ? {
          info: "border-indigo-400 bg-gradient-to-r from-indigo-600 to-violet-700 shadow-indigo-950/20",
          warning:
            "border-indigo-400 bg-gradient-to-r from-indigo-600 to-violet-700 shadow-indigo-950/20",
          danger:
            "border-indigo-400 bg-gradient-to-r from-indigo-600 to-violet-700 shadow-indigo-950/20",
        }
      : {
          info: "border-red-500 bg-gradient-to-r from-red-600 to-rose-600 shadow-red-950/20",
          warning: "border-red-500 bg-gradient-to-r from-red-600 to-rose-600 shadow-red-950/20",
          danger: "border-red-500 bg-gradient-to-r from-red-600 to-rose-600 shadow-red-950/20",
        };
  return (
    <div
      role="alert"
      className={`alert-banner flex flex-wrap items-center gap-3 rounded-xl border border-l-4 p-4 text-white shadow-lg ${tones[tone]} ${className}`}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/15 text-white">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white">{title}</p>
        {description ? <p className="text-xs text-white/90">{description}</p> : null}
      </div>
      {action}
      {dismissKey ? <DismissAlertButton alertKey={dismissKey} /> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
        <Icon name="chamados" />
      </span>
      <p className="mt-2 text-sm font-semibold text-slate-700">{title}</p>
      {description ? <p className="max-w-md text-sm text-slate-500">{description}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export const buttonPrimary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

export const buttonSecondary =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-60";

export const buttonSuccess =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60";

export const buttonDanger =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60";

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20";

export const labelClass = "mb-1.5 block text-sm font-medium text-slate-700";
