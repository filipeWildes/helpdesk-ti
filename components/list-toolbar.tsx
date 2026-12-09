"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { saveTableColumnLayoutAction } from "@/lib/controllers/dashboard";
import { COLUMN_LAYOUT_EVENT, FIXED_COLUMN_KEYS } from "./table-column-resize";
import { Icon } from "./icons";
import { ModalCancel } from "./modal-form";
import { buttonPrimary, buttonSecondary, inputClass, labelClass } from "./ui";

function Dialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
    >
      <div role="dialog" aria-modal="true" aria-label={title} className="modal-panel my-auto flex max-h-[calc(100dvh-4rem)] w-full max-w-2xl flex-col overflow-hidden whitespace-normal rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" title="Fechar" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <Icon name="fechar" className="h-4 w-4" />
          </button>
        </div>
        <div className="modal-scroll min-h-0 flex-1 px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

/**
 * Barra padronizada: a busca fica sempre visível e os filtros abrem em modal.
 * O formulário é único para preservar a busca ao aplicar os filtros.
 */
export function ListToolbar({
  q,
  placeholder = "Buscar…",
  activeCount = 0,
  clearHref,
  children,
  right,
}: {
  q: string;
  placeholder?: string;
  activeCount?: number;
  clearHref: string;
  children?: ReactNode;
  right?: ReactNode;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <>
      <div className="list-toolbar mb-5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <form method="get" className="flex flex-wrap items-center gap-2">
          <div className="search-field relative min-w-[14rem] flex-1">
            <Icon name="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              name="q"
              defaultValue={q}
              placeholder={placeholder}
              aria-label="Buscar"
              className={`${inputClass} pl-9`}
            />
          </div>
          <button type="submit" className={buttonSecondary}>
            <Icon name="busca" className="h-4 w-4" />
            Buscar
          </button>
          {children ? (
            <button type="button" onClick={() => setFiltersOpen(true)} className={buttonSecondary}>
              <Icon name="filas" className="h-4 w-4" />
              Filtros
              {activeCount > 0 ? (
                <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {activeCount}
                </span>
              ) : null}
            </button>
          ) : null}
          {activeCount > 0 || q ? (
            <Link href={clearHref} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-500 hover:text-slate-700">
              Limpar filtros
            </Link>
          ) : null}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {right}
          </div>
        </form>
      </div>

      {filtersOpen ? (
        <Dialog
          title="Filtros"
          description="Combine os campos e aplique para atualizar a lista."
          onClose={() => setFiltersOpen(false)}
        >
          <form method="get" className="space-y-4">
            {q ? <input type="hidden" name="q" value={q} /> : null}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
              <Link href={clearHref} className="text-sm font-medium text-slate-500 hover:text-slate-700">
                Limpar filtros
              </Link>
              <div className="flex gap-2">
                <ModalCancel onClose={() => setFiltersOpen(false)} />
                <button type="submit" className={buttonPrimary}>
                  <Icon name="check" className="h-4 w-4" />
                  Aplicar filtros
                </button>
              </div>
            </div>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}

export interface ColumnOption {
  key: string;
  label: string;
}

interface ColumnState {
  order: string[];
  hidden: string[];
  /** Colunas fixas liberadas pelo usuário: entram na ordem normal e podem ser ocultadas. */
  unlocked: string[];
  /** Colunas comuns bloqueadas: sempre visíveis e presas na posição. */
  locked: string[];
}

function headerKey(cell: HTMLTableCellElement, index: number): string {
  return cell.dataset.column?.trim() || `col-${index}`;
}

/** Texto do título sem a alça de largura nem o indicador de ordenação. */
function headerLabel(cell: HTMLTableCellElement): string {
  const copy = cell.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[data-col-resize], .sort-indicator").forEach((node) => node.remove());
  return (copy.textContent ?? "").replace(/[↕↑↓]/g, "").trim();
}

/**
 * Editor de colunas por lista: arraste para reordenar e clique para ocultar. A ordem e as
 * colunas ocultas ficam salvas no banco para o usuário atual, na mesma configuração que
 * o arraste dos títulos da tabela usa.
 */
export function ColumnPicker({ columns = [] }: { columns?: ColumnOption[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ColumnOption[]>(columns);
  const [state, setState] = useState<ColumnState>({
    order: columns.map((column) => column.key),
    hidden: [],
    unlocked: [],
    locked: [],
  });
  const dragging = useRef<string | null>(null);

  /** Lê a ordem aplicada na tabela no momento de abrir, então o editor nunca diverge. */
  function openEditor() {
    const nextOptions: ColumnOption[] = [...columns];
    const order: string[] = [];
    const hidden: string[] = [];
    const table = document.querySelector<HTMLTableElement>("main table[data-columns-table]");
    const head = table?.tHead?.rows[0];
    // Colunas fixas que estão desbloqueadas nesta lista (marcadas na própria tabela).
    const unlocked = (table?.dataset.unlocked ?? "").split(/\s+/).filter(Boolean);
    const locked = (table?.dataset.locked ?? "").split(/\s+/).filter(Boolean);

    if (head) {
      Array.from(head.cells).forEach((cell, index) => {
        const key = headerKey(cell, index);
        if (!nextOptions.some((option) => option.key === key)) {
          nextOptions.push({ key, label: headerLabel(cell) || key });
        }
        order.push(key);
        if (getComputedStyle(cell).display === "none") {
          hidden.push(key);
        }
      });
    }
    for (const column of columns) if (!order.includes(column.key)) order.push(column.key);

    setOptions(nextOptions);
    setState({ order, hidden, unlocked, locked });
    setOpen(true);
  }

  /** Aplica na tabela e salva a configuração do usuário para esta lista. */
  function commit(chosen: ColumnState) {
    // Só as colunas fixas ainda bloqueadas ficam fora da lista de ocultas.
    const unlocked = chosen.unlocked.filter((key) => FIXED_COLUMN_KEYS.has(key));
    // Nº e Ações não entram na lista de bloqueadas comuns: a trava delas é o desbloqueio.
    const locked = chosen.locked.filter((key) => !FIXED_COLUMN_KEYS.has(key));
    const next: ColumnState = {
      ...chosen,
      unlocked,
      locked,
      hidden: chosen.hidden.filter(
        (key) =>
          !locked.includes(key) &&
          (!FIXED_COLUMN_KEYS.has(key) || unlocked.includes(key)),
      ),
    };
    setState(next);
    const tableKey = `${pathname}#0`;
    window.dispatchEvent(
      new CustomEvent(COLUMN_LAYOUT_EVENT, {
        detail: {
          tableKey,
          order: next.order,
          hidden: next.hidden,
          unlocked: next.unlocked,
          locked: next.locked,
        },
      }),
    );
    void saveTableColumnLayoutAction({
      tableKey,
      order: next.order,
      hidden: next.hidden,
      unlocked: next.unlocked,
      locked: next.locked,
    }).catch(() => {
      // Falha ao salvar: a configuração continua aplicada nesta sessão.
    });
  }

  /** Presa: coluna fixa ainda bloqueada ou coluna comum marcada como bloqueada. */
  function isPinned(key: string) {
    return (
      (FIXED_COLUMN_KEYS.has(key) && !state.unlocked.includes(key)) ||
      state.locked.includes(key)
    );
  }

  function toggle(key: string) {
    if (isPinned(key)) return;
    commit({
      ...state,
      hidden: state.hidden.includes(key)
        ? state.hidden.filter((item) => item !== key)
        : [...state.hidden, key],
    });
  }

  /**
   * Bloqueia ou desbloqueia a coluna. Fixa: bloqueada fica presa à borda e sempre
   * visível; desbloqueada entra na ordem normal. Comum: bloqueada fica sempre
   * visível e não pode ser movida; desbloqueada volta ao comportamento normal.
   */
  function toggleLock(key: string) {
    if (FIXED_COLUMN_KEYS.has(key)) {
      const unlocked = state.unlocked.includes(key)
        ? state.unlocked.filter((item) => item !== key)
        : [...state.unlocked, key];
      const hidden = unlocked.includes(key)
        ? state.hidden
        : state.hidden.filter((item) => item !== key);
      commit({ ...state, unlocked, hidden });
      return;
    }
    const locked = state.locked.includes(key)
      ? state.locked.filter((item) => item !== key)
      : [...state.locked, key];
    commit({
      ...state,
      locked,
      hidden: locked.includes(key)
        ? state.hidden.filter((item) => item !== key)
        : state.hidden,
    });
  }

  function move(key: string, direction: -1 | 1) {
    if (isPinned(key)) return;
    const index = state.order.indexOf(key);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= state.order.length) return;
    const order = [...state.order];
    const [moved] = order.splice(index, 1);
    order.splice(target, 0, moved);
    commit({ ...state, order });
  }

  function drop(targetKey: string) {
    const fromKey = dragging.current;
    dragging.current = null;
    if (!fromKey || fromKey === targetKey || isPinned(targetKey)) return;
    const order = [...state.order];
    const from = order.indexOf(fromKey);
    const to = order.indexOf(targetKey);
    if (from < 0 || to < 0) return;
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    commit({ ...state, order });
  }

  return (
    <>
      <button type="button" onClick={openEditor} className={buttonSecondary}>
        <Icon name="editar" className="h-4 w-4" />
        Colunas
      </button>
      {open ? (
        <Dialog
          title="Configuração de colunas"
          description="Arraste as linhas para reordenar aqui dentro. Clique em uma coluna para esmaecê-la e ocultá-la. Use Bloquear/Desbloquear em qualquer coluna: bloqueada, ela fica sempre visível e presa na posição; desbloqueada, entra na ordem normal e pode ser movida e ocultada. Nº e Ações já vêm bloqueadas e presas às pontas. Para mudar a largura, arraste a linha que separa os títulos na própria tabela. A configuração fica salva para o seu usuário."
          onClose={() => setOpen(false)}
        >
          <ul className="divide-y divide-slate-200">
            {state.order.map((key) => {
              const column = options.find((item) => item.key === key);
              if (!column) return null;
              const hidden = state.hidden.includes(key);
              const pinned = isPinned(key);
              return (
                <li
                  key={key}
                  draggable={!pinned}
                  onDragStart={() => {
                    dragging.current = pinned ? null : key;
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    drop(key);
                  }}
                  className={`flex items-center gap-2 py-2.5 transition ${
                    hidden ? "opacity-40" : ""
                  }`}
                >
                  <span className="px-1 text-slate-400" aria-hidden="true">
                    ⠿
                  </span>
                  <span className="flex-1 text-sm font-medium text-slate-700">{column.label}</span>
                  <button type="button" disabled={pinned} onClick={() => move(key, -1)} className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" aria-label={`Mover ${column.label} para cima`}>
                    ↑
                  </button>
                  <button type="button" disabled={pinned} onClick={() => move(key, 1)} className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" aria-label={`Mover ${column.label} para baixo`}>
                    ↓
                  </button>
                  {pinned ? (
                    <span
                      title="Bloqueada: sempre visível e na mesma posição"
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-500"
                    >
                      {FIXED_COLUMN_KEYS.has(key) ? "Fixa" : "Bloqueada"}
                    </span>
                  ) : (
                    <button type="button" onClick={() => toggle(key)} className="rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      {hidden ? "Mostrar" : "Ocultar"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleLock(key)}
                    title={
                      pinned
                        ? "Desbloquear: a coluna entra na ordem normal e pode ser movida e ocultada"
                        : "Bloquear: a coluna fica sempre visível e presa na posição"
                    }
                    className={`rounded border px-2 py-1 text-xs font-medium ${
                      pinned
                        ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                        : "border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {pinned ? "Desbloquear" : "Bloquear"}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex justify-end gap-2">
            <ModalCancel onClose={() => setOpen(false)} />
            <button type="button" onClick={() => setOpen(false)} className={buttonPrimary}>
              Concluir
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

export function FilterField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className={labelClass} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </div>
  );
}
