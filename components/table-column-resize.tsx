"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { saveTableColumnLayoutAction, saveTableColumnWidthsAction } from "@/lib/controllers/dashboard";

type Widths = Record<string, number>;

export interface TableColumnLayout {
  order: string[];
  hidden: string[];
  /** Colunas fixas que o usuário liberou (deixam de ser presas e podem ser ocultadas). */
  unlocked?: string[];
  /** Colunas comuns bloqueadas pelo usuário: sempre visíveis e fora da ordenação. */
  locked?: string[];
}

/** Evento usado pelo editor de colunas para aplicar a ordem sem recarregar a página. */
export const COLUMN_LAYOUT_EVENT = "helpdesk:colunas";

/**
 * Colunas sempre visíveis em todas as listas: o Nº fica preso à esquerda e as
 * Ações à direita, mesmo com a rolagem horizontal, e não podem ser ocultadas
 * pelo editor de colunas.
 */
export const FIXED_COLUMN_KEYS: ReadonlySet<string> = new Set(["numero", "acoes"]);

export interface ColumnLayoutDetail {
  tableKey: string;
  order: string[];
  hidden: string[];
  unlocked?: string[];
  locked?: string[];
}

const MIN_WIDTH = 48;
const MAX_WIDTH = 900;
/** Distância (px) à esquerda da divisória que ainda inicia o ajuste de largura. */
const EDGE_TOLERANCE = 8;

function cellKey(cell: HTMLElement, index: number): string {
  return cell.dataset.column?.trim() || `col-${index}`;
}

/** Células da linha (cabeçalho ou corpo), na ordem em que estão na tela. */
function rowCells(row: HTMLTableRowElement): HTMLElement[] {
  return Array.from(row.querySelectorAll<HTMLElement>(":scope > th, :scope > td"));
}

function headerCells(table: HTMLTableElement): HTMLTableCellElement[] {
  return Array.from(table.tHead?.rows[0]?.cells ?? []);
}

/** Chave da lista: rota atual + posição da tabela na página. */
function listKey(index: number): string {
  return `${window.location.pathname}#${index}`;
}

/**
 * Resolução do dispositivo em que a lista está aberta. Larguras de coluna são
 * ajustadas para caber na tela, então cada resolução (arredondada para 100 px)
 * guarda um conjunto próprio de larguras: o notebook e o celular do mesmo
 * usuário não compartilham mais a mesma medida.
 */
function screenKey(): string {
  const width = Math.round(window.innerWidth / 100) * 100;
  const height = Math.round(window.innerHeight / 100) * 100;
  return `${width}x${height}`;
}

/** Chave das larguras: lista + resolução atual. */
function widthsKey(key: string): string {
  return `${key}@${screenKey()}`;
}

function tablesOnPage(): HTMLTableElement[] {
  return Array.from(document.querySelectorAll<HTMLTableElement>("main table[data-columns-table]"));
}

/**
 * Largura total explícita da tabela. O `min-width` também precisa ser fixado: a classe
 * `min-w-full` deixa o mínimo em 100% do container e, quando a soma das colunas é menor
 * que a área visível, o navegador estica todas as colunas para preencher — era isso que
 * fazia as outras colunas mudarem de largura ao arrastar apenas uma.
 */
function setTableWidth(table: HTMLTableElement, total: number) {
  table.style.width = `${total}px`;
  table.style.minWidth = `${total}px`;
}

/**
 * Preferências de coluna de cada lista: a ordem e as colunas ocultas vêm do editor de
 * colunas e a largura é ajustada arrastando a linha que separa os títulos. Tudo fica salvo
 * no banco por usuário e é reaplicado a cada lista aberta.
 */
export function TableColumnResize({
  initial = {},
  layouts = {},
}: {
  initial?: Record<string, Widths>;
  layouts?: Record<string, TableColumnLayout>;
}) {
  const pathname = usePathname();
  const saved = useRef<Record<string, Widths>>(initial);
  const savedLayouts = useRef<Record<string, TableColumnLayout>>(layouts);
  const reapply = useRef<() => void>(() => {});

  // Preferências novas vindas do servidor entram no mapa sem sobrescrever o que acabou
  // de ser ajustado nesta sessão (o próximo carregamento já traz o valor salvo).
  useEffect(() => {
    for (const [key, widths] of Object.entries(initial)) {
      if (!saved.current[key]) saved.current[key] = widths;
    }
    for (const [key, layout] of Object.entries(layouts)) {
      if (!savedLayouts.current[key]) savedLayouts.current[key] = layout;
    }
    reapply.current();
  }, [initial, layouts]);

  useEffect(() => {
    let frame = 0;
    let stopResize: (() => void) | null = null;

    const applyLayout = (table: HTMLTableElement, key: string) => {
      const layout = savedLayouts.current[key];
      if (!layout) return;
      // Nº e Ações só saem da lista quando o usuário as desbloqueia; presas,
      // continuam fixas mesmo com uma configuração antiga que as escondeu.
      const unlocked = (layout.unlocked ?? []).filter((column) => FIXED_COLUMN_KEYS.has(column));
      const unlockedSet = new Set(unlocked);
      const isLocked = (column: string) =>
        FIXED_COLUMN_KEYS.has(column) && !unlockedSet.has(column);
      // Coluna bloqueada pelo usuário também não pode ficar oculta.
      const lockedSet = new Set(layout.locked ?? []);
      const hidden = new Set(
        layout.hidden.filter((column) => !isLocked(column) && !lockedSet.has(column)),
      );

      // O CSS prende as colunas fixas pela chave da tabela; liberar tira a
      // marcação e a célula volta a rolar junto com as demais.
      const unlockedAttr = unlocked.join(" ");
      if ((table.dataset.unlocked ?? "") !== unlockedAttr) {
        table.dataset.unlocked = unlockedAttr;
      }
      // O editor de colunas lê daqui as colunas comuns já bloqueadas.
      const lockedAttr = [...lockedSet].join(" ");
      if ((table.dataset.locked ?? "") !== lockedAttr) {
        table.dataset.locked = lockedAttr;
      }
      const order = layout.order;

      for (const row of Array.from(table.rows)) {
        const cells = rowCells(row);
        cells.forEach((cell, index) => {
          if (!cell.dataset.column) cell.dataset.column = `col-${index}`;
          const display = hidden.has(cell.dataset.column ?? "") ? "none" : "";
          if (cell.style.display !== display) cell.style.display = display;
        });
        if (!order.length) continue;

        const byKey = new Map(cells.map((cell) => [cell.dataset.column as string, cell]));
        const current = cells.map((cell) => cell.dataset.column as string);
        let desired = [
          ...order.filter((column) => byKey.has(column)),
          ...current.filter((column) => !order.includes(column)),
        ];
        // Nº e Ações presas ficam sempre nas pontas: uma ordem salva antiga que
        // as colocou no meio não pode deslocar as demais colunas.
        if (desired.includes("numero") && isLocked("numero")) {
          desired = ["numero", ...desired.filter((column) => column !== "numero")];
        }
        if (desired.includes("acoes") && isLocked("acoes")) {
          desired = [...desired.filter((column) => column !== "acoes"), "acoes"];
        }
        if (desired.every((column, index) => column === current[index])) continue;

        desired.forEach((column, index) => {
          const cell = byKey.get(column);
          if (!cell) return;
          const reference = row.children[index] ?? null;
          if (reference !== cell) row.insertBefore(cell, reference);
        });
      }
    };

    const applySavedWidths = (table: HTMLTableElement, key: string) => {
      // Preferência da resolução atual; as salvas antes desta separação (só a
      // rota) continuam valendo como primeiro ajuste até o usuário mexer de novo.
      const widths = saved.current[widthsKey(key)] ?? saved.current[key];
      if (!widths) return;
      const headers = headerCells(table);
      const fixed: Array<[HTMLTableCellElement, number]> = [];
      const missing: Array<[HTMLTableCellElement, number]> = [];
      headers.forEach((header, index) => {
        if (!header.dataset.column) header.dataset.column = `col-${index}`;
        // Colunas ocultas ficam fora da conta: com `table-layout: fixed` a largura
        // reservada a elas é redistribuída entre as visíveis, esticando as colunas
        // que o usuário ajustou (era o que fazia a largura salva "mudar de tamanho").
        if (!header.getClientRects().length) {
          header.style.width = "";
          return;
        }
        const width = widths[cellKey(header, index)];
        if (width) fixed.push([header, width]);
        else missing.push([header, Math.max(MIN_WIDTH, Math.round(header.getBoundingClientRect().width))]);
      });
      if (!fixed.length) return;

      let total = 0;
      for (const [header, width] of fixed) {
        header.style.width = `${width}px`;
        total += width;
      }
      // Colunas novas (ainda sem largura salva) mantêm o tamanho atual, em vez de
      // fazer o navegador redistribuir a largura das colunas já ajustadas.
      for (const [header, width] of missing) {
        header.style.width = `${width}px`;
        total += width;
      }
      table.style.tableLayout = "fixed";
      // A largura total precisa ser explícita: com `table-layout: fixed` e largura
      // automática o navegador mantém a largura antiga da tabela e apenas redistribui
      // as colunas, então o ajuste feito pelo usuário não apareceria.
      setTableWidth(table, total);
    };

    /**
     * Começa o ajuste a partir do clique na linha que separa duas colunas. O evento é
     * ouvido no documento para funcionar em qualquer lista, mesmo que o cabeçalho seja
     * recriado pela navegação/revalidação da página.
     */
    const beginResize = (
      event: PointerEvent,
      table: HTMLTableElement,
      header: HTMLTableCellElement,
      key: string,
    ) => {
      const headers = headerCells(table);
      const startWidth = header.getBoundingClientRect().width;
      if (startWidth <= 0) return;

      // Congela as medidas atuais para o layout fixo não redistribuir no arraste.
      table.style.tableLayout = "fixed";
      const widths = new Map<HTMLTableCellElement, number>();
      for (const cell of headers) {
        const width = Math.round(cell.getBoundingClientRect().width);
        if (width <= 0) continue;
        cell.style.width = `${width}px`;
        widths.set(cell, width);
      }
      const totalWidth = () => {
        let total = 0;
        for (const value of widths.values()) total += value;
        return total;
      };
      // Sem largura explícita na tabela o navegador ignora o crescimento das colunas.
      setTableWidth(table, totalWidth());

      const startX = event.clientX;
      const handle = header.querySelector<HTMLElement>("[data-col-resize]");
      const previousSelect = document.body.style.userSelect;
      const previousCursor = document.body.style.cursor;
      document.body.style.userSelect = "none";
      document.body.style.cursor = "col-resize";
      if (handle) handle.dataset.active = "1";
      table.dataset.colResizing = "1";

      let moved = false;

      const onMove = (move: PointerEvent) => {
        const delta = move.clientX - startX;
        if (!moved && Math.abs(delta) > 2) moved = true;
        const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(startWidth + delta)));
        header.style.width = `${width}px`;
        widths.set(header, width);
        setTableWidth(table, totalWidth());
      };

      const cleanup = () => {
        document.removeEventListener("pointermove", onMove, true);
        document.removeEventListener("pointerup", onUp, true);
        document.removeEventListener("pointercancel", onCancel, true);
        document.body.style.userSelect = previousSelect;
        document.body.style.cursor = previousCursor;
        if (handle) delete handle.dataset.active;
        delete table.dataset.colResizing;
        stopResize = null;
      };

      const onUp = () => {
        // Sem clique disparado no fim do arraste: o título da coluna não deve ordenar.
        if (moved) {
          const blockClick = (click: MouseEvent) => {
            click.preventDefault();
            click.stopPropagation();
            document.removeEventListener("click", blockClick, true);
          };
          document.addEventListener("click", blockClick, true);
          window.setTimeout(
            () => document.removeEventListener("click", blockClick, true),
            0,
          );
        }

        cleanup();

        const next: Widths = {};
        for (const [cell, width] of widths) {
          const index = headers.indexOf(cell);
          if (index >= 0) next[cellKey(cell, index)] = width;
        }
        const keyForWidths = widthsKey(key);
        saved.current[keyForWidths] = next;
        void saveTableColumnWidthsAction({ tableKey: keyForWidths, widths: next }).catch(() => {
          // Falha ao salvar: a largura vale nesta sessão e a próxima tentativa repete.
        });
      };

      const onCancel = () => cleanup();

      document.addEventListener("pointermove", onMove, true);
      document.addEventListener("pointerup", onUp, true);
      document.addEventListener("pointercancel", onCancel, true);
      stopResize = cleanup;
    };

    /** Detecta o clique na divisória (borda direita do título) e inicia o ajuste. */
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || stopResize) return;
      const target = event.target as Element | null;
      const header = target?.closest?.("thead th") as HTMLTableCellElement | null;
      if (!header) return;
      const table = header.closest("table") as HTMLTableElement | null;
      if (!table || !table.hasAttribute("data-columns-table")) return;

      const headers = headerCells(table);
      // Todas as colunas ajustam, inclusive a última: a largura total da tabela
      // acompanha o arraste, então a borda direita dela também serve de alça.
      if (!headers.includes(header)) return;

      const distance = header.getBoundingClientRect().right - event.clientX;
      if (distance < -1 || distance > EDGE_TOLERANCE) return;

      const position = tablesOnPage().indexOf(table);
      if (position < 0) return;

      event.preventDefault();
      event.stopPropagation();
      beginResize(event, table, header, listKey(position));
    };

    const onLayoutEvent = (event: Event) => {
      const detail = (event as CustomEvent<ColumnLayoutDetail>).detail;
      if (!detail?.tableKey) return;
      const tables = tablesOnPage();
      const table = tables.find((_, position) => listKey(position) === detail.tableKey);
      if (!table) return;
      savedLayouts.current[detail.tableKey] = {
        order: Array.isArray(detail.order) ? detail.order : [],
        hidden: Array.isArray(detail.hidden) ? detail.hidden : [],
        unlocked: Array.isArray(detail.unlocked) ? detail.unlocked : [],
        locked: Array.isArray(detail.locked) ? detail.locked : [],
      };
      applyLayout(table, detail.tableKey);
    };

    const enhance = () => {
      const tables = tablesOnPage();
      tables.forEach((table, index) => {
        const head = table.tHead?.rows[0];
        if (!head) return;
        const key = listKey(index);
        applyLayout(table, key);
        applySavedWidths(table, key);

        Array.from(head.cells).forEach((header) => {
          if (header.dataset.resizeReady === "1") return;
          header.dataset.resizeReady = "1";
          if (getComputedStyle(header).position === "static") {
            header.style.position = "relative";
          }

          // A alça desenha a linha de divisão e dá o cursor de redimensionar; o arraste
          // em si é detectado pelo listener do documento.
          const handle = document.createElement("span");
          handle.className = "col-resize-handle";
          handle.dataset.colResize = "1";
          handle.setAttribute("aria-hidden", "true");
          header.appendChild(handle);

          // O clique na alça não deve acionar a ordenação do título.
          handle.addEventListener("click", (event) => event.stopPropagation());
        });
      });
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener(COLUMN_LAYOUT_EVENT, onLayoutEvent);

    // Ao mudar o tamanho da janela (outro monitor, rotação do tablet, janela
    // redimensionada) as larguras da nova resolução são aplicadas sozinhas.
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => enhance(), 250);
    };
    window.addEventListener("resize", onResize);

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        enhance();
      });
    };

    const observer = new MutationObserver(schedule);
    observer.observe(document.querySelector("main") ?? document.body, {
      childList: true,
      subtree: true,
    });
    enhance();
    reapply.current = enhance;

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener(COLUMN_LAYOUT_EVENT, onLayoutEvent);
      window.removeEventListener("resize", onResize);
      window.clearTimeout(resizeTimer);
      stopResize?.();
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      reapply.current = () => {};
    };
  }, [pathname]);

  return null;
}
