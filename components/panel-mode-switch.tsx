import { saveDashboardModeAction } from "@/lib/actions";
import { Icon } from "./icons";
import type { DashboardMode } from "@/lib/types";

/** Seletor padronizado de exibição usado pelos painéis com resumo e dashboard. */
export function PanelModeSwitch({
  mode,
  label = "Exibição",
}: {
  mode: DashboardMode;
  label?: string;
}) {
  const options: Array<{ value: DashboardMode; label: string }> = [
    { value: "resumo", label: "Resumo" },
    { value: "dashboard", label: "Dashboard" },
    { value: "ambos", label: "Os dois" },
  ];

  return (
    <form
      action={saveDashboardModeAction}
      className="panel-mode-switch flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm"
    >
      <span className="mr-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <Icon name="painel" className="h-4 w-4" />
        {label}
      </span>
      {options.map((option) => (
        <button
          key={option.value}
          type="submit"
          name="mode"
          value={option.value}
          className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
            mode === option.value
              ? "bg-indigo-600 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          {option.label}
        </button>
      ))}
    </form>
  );
}
