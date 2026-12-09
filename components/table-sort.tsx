"use client";

import { useEffect } from "react";

type Direction = "asc" | "desc" | null;

interface HeaderState {
  direction: Direction;
  indicator: HTMLSpanElement;
}

const originalRows = new WeakMap<HTMLTableElement, HTMLTableRowElement[]>();
const headerStates = new WeakMap<HTMLTableCellElement, HeaderState>();

function parseSortValue(raw: string): string | number {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) return "";

  const date = text.match(
    /^(\d{2})\/(\d{2})\/(\d{4})(?:[,\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (date) {
    const [, day, month, year, hour = "0", minute = "0", second = "0"] = date;
    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    ).getTime();
  }

  const number = text.replace(/\./g, "").replace(",", ".");
  if (/^-?\d+(?:\.\d+)?$/.test(number)) return Number(number);
  return text.toLocaleLowerCase("pt-BR");
}

function cellValue(row: HTMLTableRowElement, index: number): string | number {
  const cell = row.cells[index];
  if (!cell) return "";
  const explicit = cell.dataset.sortValue;
  return parseSortValue(explicit ?? cell.textContent ?? "");
}

function compare(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const emptyA = a === "";
  const emptyB = b === "";
  if (emptyA && emptyB) return 0;
  if (emptyA) return 1;
  if (emptyB) return -1;
  return String(a).localeCompare(String(b), "pt-BR", { numeric: true, sensitivity: "base" });
}

function headerKey(header: HTMLTableCellElement): string {
  return (header.dataset.column ?? header.textContent ?? "").trim().toLocaleLowerCase("pt-BR");
}

function isSortable(header: HTMLTableCellElement): boolean {
  const key = headerKey(header);
  if (!key || header.dataset.sort === "none") return false;
  if (["acoes", "ações", "action", "actions"].includes(key)) return false;
  return Boolean(header.textContent?.trim());
}

function applySort(table: HTMLTableElement, header: HTMLTableCellElement) {
  const tbody = table.tBodies[0];
  if (!tbody) return;
  const index = header.cellIndex;
  const current = headerStates.get(header) ?? {
    direction: null,
    indicator: document.createElement("span"),
  };
  const next: Direction =
    current.direction === null ? "asc" : current.direction === "asc" ? "desc" : null;
  current.direction = next;
  headerStates.set(header, current);

  for (const th of Array.from(table.tHead?.rows[0]?.cells ?? [])) {
    if (th === header) continue;
    const state = headerStates.get(th);
    if (!state) continue;
    state.direction = null;
    state.indicator.textContent = "↕";
    th.setAttribute("aria-sort", "none");
  }

  current.indicator.textContent = next === "asc" ? "↑" : next === "desc" ? "↓" : "↕";
  header.setAttribute(
    "aria-sort",
    next === "asc" ? "ascending" : next === "desc" ? "descending" : "none",
  );

  // Linhas reordenadas pela tabela são as mesmas do cache, então ele continua válido. Já
  // quando a lista é atualizada (registro criado ou excluído), o conjunto muda e o cache
  // precisa ser refeito: senão as linhas novas ficariam de fora da ordenação, presas no
  // topo da lista.
  const rows = Array.from(tbody.rows);
  const present = new Set(rows);
  const cached = originalRows.get(table);
  const stale =
    !cached || cached.length !== rows.length || cached.some((row) => !present.has(row));
  const originals = stale ? rows : cached;
  originalRows.set(table, originals);

  if (next === null) {
    for (const row of originals) tbody.appendChild(row);
    return;
  }

  const sorted = [...originals].sort((left, right) => {
    const result = compare(cellValue(left, index), cellValue(right, index));
    return next === "asc" ? result : -result;
  });
  for (const row of sorted) tbody.appendChild(row);
}

function enhanceTable(table: HTMLTableElement) {
  if (table.dataset.sortReady === "1") return;
  const headRow = table.tHead?.rows[0];
  const tbody = table.tBodies[0];
  if (!headRow || !tbody || !tbody.rows.length) return;
  table.dataset.sortReady = "1";

  for (const header of Array.from(headRow.cells)) {
    if (!isSortable(header)) continue;
    const indicator = document.createElement("span");
    indicator.className = "sort-indicator";
    indicator.textContent = "↕";
    indicator.setAttribute("aria-hidden", "true");
    header.appendChild(indicator);
    header.classList.add("sortable-th");
    header.tabIndex = 0;
    header.setAttribute("aria-sort", "none");
    header.title = `Ordenar por ${header.textContent?.replace("↕", "").trim()}`;
    headerStates.set(header, { direction: null, indicator });

    header.addEventListener("click", () => applySort(table, header));
    header.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      applySort(table, header);
    });
  }
}

/** Ativa a ordenação por clique em qualquer tabela de dados renderizada no sistema. */
export function TableSort() {
  useEffect(() => {
    const enhanceAll = () => {
      for (const table of Array.from(document.querySelectorAll<HTMLTableElement>("main table"))) {
        enhanceTable(table);
      }
    };

    enhanceAll();
    const observer = new MutationObserver(enhanceAll);
    observer.observe(document.querySelector("main") ?? document.body, {
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, []);

  return null;
}
