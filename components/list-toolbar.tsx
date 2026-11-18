"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Icon } from "./icons";
import { ImageVisibilityToggle } from "./image-visibility";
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
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
    >
      <div role="dialog" aria-modal="true" aria-label={title} className="my-8 w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <Icon name="fechar" className="h-4 w-4" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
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
  showImageToggle = true,
}: {
  q: string;
  placeholder?: string;
  activeCount?: number;
  clearHref: string;
  children?: ReactNode;
  right?: ReactNode;
  showImageToggle?: boolean;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <>
      <div className="list-toolbar mb-5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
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
            {showImageToggle ? <ImageVisibilityToggle /> : null}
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
                <button type="button" onClick={() => setFiltersOpen(false)} className={buttonSecondary}>
                  Cancelar
                </button>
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

interface ColumnOption {
  key: string;
  label: string;
}

interface ColumnState {
  order: string[];
  hidden: string[];
}

/**
 * Editor de colunas por lista: arraste para ordenar e clique para esmaecer/ocultar.
 * A preferência fica no navegador e é aplicada às tabelas marcadas com data-columns-table.
 */
export function ColumnPicker({
  columns,
  storageKey,
}: {
  columns: ColumnOption[];
  storageKey: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ColumnState>({
    order: columns.map((column) => column.key),
    hidden: [],
  });
  const dragging = useRef<string | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(`helpdesk.columns.${storageKey}`);
      if (!stored) return;
      const parsed = JSON.parse(stored) as Partial<ColumnState>;
      const valid = new Set(columns.map((column) => column.key));
      const order = (parsed.order ?? []).filter((key) => valid.has(key));
      for (const column of columns) if (!order.includes(column.key)) order.push(column.key);
      setState({ order, hidden: (parsed.hidden ?? []).filter((key) => valid.has(key)) });
    } catch {
      // Preferência inválida: mantém a ordem padrão.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    const apply = () => {
      const tables = document.querySelectorAll<HTMLTableElement>("table[data-columns-table]");
      tables.forEach((table) => {
        table.querySelectorAll<HTMLElement>("tr").forEach((row) => {
          const cells = new Map<string, HTMLElement>();
          row.querySelectorAll<HTMLElement>(":scope > [data-column]").forEach((cell) => {
            const key = cell.dataset.column;
            if (key) cells.set(key, cell);
          });
          for (const [key, cell] of cells) {
            cell.style.display = state.hidden.includes(key) ? "none" : "";
          }
          const ordered = state.order.map((key) => cells.get(key)).filter(Boolean) as HTMLElement[];
          if (ordered.length > 1) {
            const marker = document.createComment("columns");
            ordered[0].before(marker);
            ordered.forEach((cell) => marker.before(cell));
            marker.remove();
          }
        });
      });
    };

    apply();
    try {
      window.localStorage.setItem(`helpdesk.columns.${storageKey}`, JSON.stringify(state));
    } catch {
      // Sem armazenamento local: a alteração vale só nesta página.
    }

  }, [state, storageKey]);

  function toggle(key: string) {
    setState((current) => ({
      ...current,
      hidden: current.hidden.includes(key)
        ? current.hidden.filter((item) => item !== key)
        : [...current.hidden, key],
    }));
  }

  function move(key: string, direction: -1 | 1) {
    setState((current) => {
      const index = current.order.indexOf(key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.order.length) return current;
      const order = [...current.order];
      const [moved] = order.splice(index, 1);
      order.splice(target, 0, moved);
      return { ...current, order };
    });
  }

  function drop(targetKey: string) {
    const fromKey = dragging.current;
    dragging.current = null;
    if (!fromKey || fromKey === targetKey) return;
    setState((current) => {
      const order = [...current.order];
      const from = order.indexOf(fromKey);
      const to = order.indexOf(targetKey);
      if (from < 0 || to < 0) return current;
      const [moved] = order.splice(from, 1);
      order.splice(to, 0, moved);
      return { ...current, order };
    });
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonSecondary}>
        <Icon name="editar" className="h-4 w-4" />
        Colunas
      </button>
      {open ? (
        <Dialog
          title="Colunas em exibição"
          description="Arraste para reordenar. Clique em uma coluna para esmaecê-la e ocultá-la da lista."
          onClose={() => setOpen(false)}
        >
          <ul className="divide-y divide-slate-200">
            {state.order.map((key) => {
              const column = columns.find((item) => item.key === key);
              if (!column) return null;
              const hidden = state.hidden.includes(key);
              return (
                <li
                  key={key}
                  draggable
                  onDragStart={() => {
                    dragging.current = key;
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
                  <span className="cursor-grab px-1 text-slate-400" aria-hidden="true">
                    ⠿
                  </span>
                  <span className="flex-1 text-sm font-medium text-slate-700">{column.label}</span>
                  <button type="button" onClick={() => move(key, -1)} className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50" aria-label={`Mover ${column.label} para cima`}>
                    ↑
                  </button>
                  <button type="button" onClick={() => move(key, 1)} className="rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50" aria-label={`Mover ${column.label} para baixo`}>
                    ↓
                  </button>
                  <button type="button" onClick={() => toggle(key)} className="rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    {hidden ? "Mostrar" : "Ocultar"}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex justify-end">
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
