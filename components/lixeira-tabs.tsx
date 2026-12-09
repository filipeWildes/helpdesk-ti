import Link from "next/link";

/**
 * Abas da lixeira: cada lixeira reúne dois grupos de itens (chamados excluídos e
 * rascunhos, ou mensagens excluídas e entradas dispensadas) e as abas alternam
 * entre eles sem sair do mesmo quadro.
 */
export function LixeiraTabs({
  tabs,
}: {
  tabs: Array<{ href: string; label: string; count: number; active: boolean }>;
}) {
  return (
    <div className="lixeira-tabs mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            tab.active
              ? "bg-indigo-500/10 text-indigo-700 ring-1 ring-inset ring-indigo-200"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          }`}
        >
          {tab.label}
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
              tab.active ? "bg-indigo-500 text-white" : "bg-slate-100 text-slate-500"
            }`}
          >
            {tab.count}
          </span>
        </Link>
      ))}
    </div>
  );
}
