"use client";

import { useMemo, useState } from "react";
import { stockBadgeClass } from "@/lib/stock-tone";
import { Icon } from "../icons";
import { ModalCancel } from "../modal-form";
import { inputClass, labelClass } from "../ui";
import { PendingSubmit } from "./pending-submit";

const NEED_OPTIONS = [
  { value: "disponibilidade", label: "Conforme disponibilidade" },
  { value: "imediato", label: "Imediato" },
  { value: "data", label: "Data especificada" },
] as const;

export interface RequestSupplyView {
  id: number;
  name: string;
  model: string;
  categoryLabel?: string;
  unitLabel: string;
  stock: number;
  minStock: number;
}

export interface RequestAreaView {
  slug: string;
  label: string;
  supplies: RequestSupplyView[];
}

export interface RequestTypeView {
  slug: string;
  label: string;
  description: string;
}

const PENDING = {
  title: "A IA está redigindo o e-mail…",
  description:
    "O modelo do tipo, os itens selecionados, o prazo e o conteúdo dos anexos estão sendo usados para montar a prévia. Ela abre em seguida para você revisar.",
} as const;

const QUANTITY_INPUT =
  "w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-400";

/** Larguras fixas das colunas de estoque: o cabeçalho e as linhas usam as mesmas. */
const STOCK_COLUMN = "min-w-24 shrink-0";
const MIN_COLUMN = "min-w-20 shrink-0";

/** Colunas Saldo e Mínimo, cada uma no próprio lugar da lista. */
function StockCells({ supply }: { supply: RequestSupplyView }) {
  const unit = supply.unitLabel.toLowerCase();
  return (
    <>
      <span
        className={`${STOCK_COLUMN} inline-flex h-6 items-center justify-center whitespace-nowrap rounded-md px-2 text-[11px] font-semibold tabular-nums ring-1 ring-inset ${stockBadgeClass(
          supply.stock,
          supply.minStock,
        )}`}
        title={`Saldo em estoque: ${supply.stock} ${unit}`}
      >
        {supply.stock} {unit}
      </span>
      <span
        className={`${MIN_COLUMN} inline-flex h-6 items-center justify-center whitespace-nowrap rounded-md bg-slate-50 px-2 text-[11px] font-semibold tabular-nums text-slate-600 ring-1 ring-inset ring-slate-200`}
        title={`Quantidade mínima em estoque: ${supply.minStock} ${unit}`}
      >
        {supply.minStock} {unit}
      </span>
    </>
  );
}

/** Coluna da lista que pode ordenar: nome do item ou saldo em estoque. */
type SupplySortKey = "item" | "saldo";
type SupplySort = { key: SupplySortKey; dir: "asc" | "desc" };

/** Seta do título ordenável: neutra, crescente ou decrescente. */
function SortArrow({ active, dir }: { active: boolean; dir: "asc" | "desc" }) {
  return (
    <span className="text-[10px] text-slate-400" aria-hidden>
      {active ? (dir === "asc" ? "↑" : "↓") : "↕"}
    </span>
  );
}

/**
 * Cabeçalho das colunas da lista: item, saldo, mínimo e quantidade. Dentro da
 * área rolável ele fica fixo no topo (sticky), para as colunas continuarem
 * alinhadas às linhas mesmo com a barra de rolagem. Item e Saldo ordenam a lista
 * inteira pelo clique (crescente, decrescente e volta ao agrupamento por área).
 */
function SupplyColumnsHeader({
  withCheckbox = true,
  sticky = false,
  sort = null,
  onSort,
}: {
  withCheckbox?: boolean;
  sticky?: boolean;
  sort?: SupplySort | null;
  onSort?: (key: SupplySortKey) => void;
}) {
  const sortableClass =
    "flex items-center gap-1 py-0 text-[10px] font-semibold uppercase tracking-wide text-slate-500 transition hover:text-indigo-700";
  return (
    <div
      className={`flex h-6 items-center gap-2 border-b border-slate-200 bg-white px-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 ${
        sticky ? "sticky top-0 z-20" : ""
      }`}
    >
      {withCheckbox ? <span className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {onSort ? (
        <button
          type="button"
          onClick={() => onSort("item")}
          title="Ordenar por item"
          aria-label="Ordenar por item"
          className={`${sortableClass} min-w-0 flex-1 justify-start`}
        >
          Item
          <SortArrow active={sort?.key === "item"} dir={sort?.dir ?? "asc"} />
        </button>
      ) : (
        <span className="min-w-0 flex-1">Item</span>
      )}
      {onSort ? (
        <button
          type="button"
          onClick={() => onSort("saldo")}
          title="Ordenar por saldo"
          aria-label="Ordenar por saldo"
          className={`${sortableClass} ${STOCK_COLUMN} justify-center`}
        >
          Saldo
          <SortArrow active={sort?.key === "saldo"} dir={sort?.dir ?? "asc"} />
        </button>
      ) : (
        <span className={`${STOCK_COLUMN} text-center`}>Saldo</span>
      )}
      <span className={`${MIN_COLUMN} text-center`}>Mínimo</span>
      <span className="w-16 shrink-0 text-center">Qtd.</span>
    </div>
  );
}

/** PRAZO/NECESSIDADE: disponibilidade, imediato ou data especificada. */
function NeedFieldset({
  needBy,
  onChange,
  idPrefix,
}: {
  needBy: string;
  onChange: (value: string) => void;
  idPrefix: string;
}) {
  return (
    <fieldset>
      <legend className={labelClass}>PRAZO/NECESSIDADE</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {NEED_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              needBy === option.value
                ? "border-indigo-300 bg-indigo-50 text-indigo-800"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
          >
            <input
              type="radio"
              name="needed_by"
              value={option.value}
              checked={needBy === option.value}
              onChange={() => onChange(option.value)}
              className="h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500"
            />
            {option.label}
          </label>
        ))}
      </div>
      {needBy === "data" ? (
        <div className="mt-2 max-w-xs">
          <label className={labelClass} htmlFor={`${idPrefix}-needed-date`}>
            Data desejada
          </label>
          <input
            id={`${idPrefix}-needed-date`}
            name="needed_date"
            type="date"
            required
            className={inputClass}
          />
        </div>
      ) : (
        <input type="hidden" name="needed_date" value="" />
      )}
    </fieldset>
  );
}

/** Anexos lidos pela IA e enviados junto com o e-mail. */
function AttachmentField({
  fileNames,
  onChange,
  idPrefix,
}: {
  fileNames: string[];
  onChange: (names: string[]) => void;
  idPrefix: string;
}) {
  return (
    <div>
      <label className={labelClass} htmlFor={`${idPrefix}-attachments`}>
        Anexos (a IA lê o conteúdo e o anexo vai junto no e-mail)
      </label>
      <input
        id={`${idPrefix}-attachments`}
        name="attachments"
        type="file"
        multiple
        accept=".pdf,.txt,.csv,.md,.json,.html,.png,.jpg,.jpeg,.webp,.gif"
        onChange={(event) => onChange(Array.from(event.target.files ?? []).map((file) => file.name))}
        className="block w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 shadow-sm file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
      />
      <p className="mt-1 text-xs text-slate-500">
        PDF e arquivos de texto têm o conteúdo lido pela IA. Imagens entram como anexo. Limite de 3
        MB por envio no Microsoft Graph.
      </p>
      {fileNames.length ? (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {fileNames.map((name) => (
            <li
              key={name}
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"
            >
              <Icon name="anexo" className="h-3 w-3" />
              {name}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SubmitBar({ note }: { note: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
      <p className="text-xs text-slate-500">{note}</p>
      <div className="flex items-center gap-2">
        <ModalCancel />
        <PendingSubmit
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          icon="email"
          pending={PENDING}
        >
          Gerar prévia com IA
        </PendingSubmit>
      </div>
    </div>
  );
}

/**
 * Formulário do novo e-mail: modelo, insumos de todas as categorias com quantidade,
 * PRAZO/NECESSIDADE e anexos. A lista é agrupada por categoria e rola dentro do
 * próprio quadro; marcar um item de outra categoria não perde os já marcados.
 */
export function EmailRequestForm({
  action,
  types,
  areas,
  defaultType,
}: {
  action: (formData: FormData) => void | Promise<void>;
  types: RequestTypeView[];
  areas: RequestAreaView[];
  defaultType?: string;
}) {
  const [typeSlug, setTypeSlug] = useState(defaultType ?? types[0]?.slug ?? "");
  const [needBy, setNeedBy] = useState<string>("disponibilidade");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SupplySort | null>(null);
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [fileNames, setFileNames] = useState<string[]>([]);

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    return areas
      .map((area) => {
        if (!term) return area;
        // A busca vale para o inventário inteiro: nome, modelo, categoria ou o
        // nome da área (ex.: "impressão") trazem os itens correspondentes.
        const areaMatch = area.label.toLowerCase().includes(term);
        return {
          ...area,
          supplies: areaMatch
            ? area.supplies
            : area.supplies.filter(
                (supply) =>
                  supply.name.toLowerCase().includes(term) ||
                  supply.model.toLowerCase().includes(term) ||
                  (supply.categoryLabel ?? "").toLowerCase().includes(term),
              ),
        };
      })
      .filter((area) => area.supplies.length);
  }, [areas, search]);

  // Ordenação escolhida no cabeçalho: nome do item ou saldo. Sem ela, a lista
  // continua agrupada por área, como no cadastro de insumos.
  const orderedSupplies = useMemo(() => {
    if (!sort) return null;
    const byName = (a: RequestSupplyView, b: RequestSupplyView) =>
      a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
    return groups
      .flatMap((group) => group.supplies)
      .sort((a, b) => {
        const base = sort.key === "item" ? byName(a, b) : a.stock - b.stock;
        const ordered = base !== 0 ? base : byName(a, b);
        return sort.dir === "desc" ? -ordered : ordered;
      });
  }, [groups, sort]);

  const totalSupplies = areas.reduce((total, area) => total + area.supplies.length, 0);
  const shownSupplies = groups.reduce((total, area) => total + area.supplies.length, 0);

  const selectedCount = Object.keys(selected).length;
  const totalQuantity = Object.values(selected).reduce((sum, value) => sum + value, 0);

  function toggle(id: number) {
    setSelected((current) => {
      if (current[id]) {
        const next = { ...current };
        delete next[id];
        return next;
      }
      return { ...current, [id]: 1 };
    });
  }

  function setQuantity(id: number, value: number) {
    setSelected((current) => ({ ...current, [id]: Math.max(1, Math.min(9999, value || 1)) }));
  }

  /** Ordena por nome ou saldo; o terceiro clique volta ao agrupamento por área. */
  function toggleSort(key: SupplySortKey) {
    setSort((current) => {
      if (!current || current.key !== key) return { key, dir: "asc" };
      if (current.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  }

  /** Uma linha da lista, usada no agrupamento por área e na ordem escolhida. */
  function renderSupply(supply: RequestSupplyView) {
    const checked = Boolean(selected[supply.id]);
    return (
      <div
        key={supply.id}
        className={`flex items-center gap-2 px-2.5 py-1.5 text-sm transition ${
          checked ? "bg-indigo-50/60" : "hover:bg-slate-50"
        }`}
      >
        <input
          id={`insumo-${supply.id}`}
          type="checkbox"
          name="insumo"
          value={supply.id}
          checked={checked}
          onChange={() => toggle(supply.id)}
          className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        <label
          htmlFor={`insumo-${supply.id}`}
          className="min-w-0 flex-1 cursor-pointer text-xs leading-tight"
        >
          <span className="block truncate font-medium text-slate-800" title={supply.name}>
            {supply.name}
          </span>
          <span className="block truncate text-[11px] text-slate-500">
            {supply.categoryLabel ? `${supply.categoryLabel} · ` : ""}
            {supply.model ? `${supply.model} · ` : ""}
            {supply.unitLabel}
          </span>
        </label>
        <StockCells supply={supply} />
        <input
          type="number"
          name={`qtd_${supply.id}`}
          min={1}
          max={9999}
          value={selected[supply.id] ?? 1}
          disabled={!checked}
          onChange={(event) => setQuantity(supply.id, Number(event.target.value))}
          aria-label={`Quantidade de ${supply.name}`}
          className={QUANTITY_INPUT}
        />
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className={labelClass} htmlFor="email-tipo">
          Tipo de e-mail
        </label>
        <select
          id="email-tipo"
          name="tipo"
          required
          value={typeSlug}
          onChange={(event) => setTypeSlug(event.target.value)}
          className={inputClass}
        >
          {types.map((type) => (
            <option key={type.slug} value={type.slug}>
              {type.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">
          {types.find((type) => type.slug === typeSlug)?.description ||
            "O assunto e o corpo seguem o modelo configurado para o tipo."}
        </p>
      </div>

      <div>
        <div className="mb-1.5 flex flex-wrap items-end justify-between gap-2">
          <span className={labelClass}>
            Itens da requisição{" "}
            <span className="font-normal text-slate-500">
              · {selectedCount} selecionado(s) · {totalQuantity} unidade(s)
            </span>
          </span>
          <span className="text-xs text-slate-500">
            {totalSupplies} {totalSupplies === 1 ? "item no inventário" : "itens no inventário"}
          </span>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <Icon name="busca" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar item do inventário por nome, modelo ou categoria…"
              aria-label="Buscar item do inventário"
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-xs text-slate-800 outline-none placeholder:text-slate-400"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="shrink-0 text-[11px] font-semibold text-indigo-600 transition hover:text-indigo-500"
              >
                Limpar
              </button>
            ) : null}
            <span className="shrink-0 text-[11px] tabular-nums text-slate-500">
              {shownSupplies} de {totalSupplies}
            </span>
          </div>

          {/* Altura fixa: a lista rola na própria barra e o cabeçalho fica preso no topo. */}
          <div className="h-64 divide-y divide-slate-100 overflow-y-auto overscroll-contain">
          <SupplyColumnsHeader sticky sort={sort} onSort={toggleSort} />
          {orderedSupplies ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <span>
                  Ordenado por {sort?.key === "saldo" ? "saldo" : "item"} ·{" "}
                  {sort?.dir === "desc" ? "decrescente" : "crescente"}
                </span>
                <button
                  type="button"
                  onClick={() => setSort(null)}
                  className="text-[11px] font-semibold text-indigo-600 transition hover:text-indigo-500"
                >
                  Agrupar por área
                </button>
              </div>
              {orderedSupplies.map(renderSupply)}
            </>
          ) : groups.length ? (
            groups.map((group) => (
              <div key={group.slug}>
                <p className="border-b border-slate-100 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {group.label}
                </p>
                {group.supplies.map(renderSupply)}
              </div>
            ))
          ) : (
            <p className="px-3 py-6 text-center text-xs text-slate-500">
              Nenhum insumo cadastrado (ou nenhum resultado para o filtro).
            </p>
          )}
          </div>
        </div>

        <p className="mt-1 text-xs text-slate-500">
          A busca percorre o inventário inteiro: marque ao menos um item, informe a quantidade e
          envie itens de categorias diferentes na mesma requisição. Clique em <b>Item</b> ou{" "}
          <b>Saldo</b> no cabeçalho para reordenar a lista inteira; clique de novo para inverter e
          uma terceira vez para voltar ao agrupamento por área.
        </p>
      </div>

      <NeedFieldset needBy={needBy} onChange={setNeedBy} idPrefix="email" />
      <AttachmentField
        fileNames={fileNames}
        onChange={setFileNames}
        idPrefix="email"
      />
      <SubmitBar note="Nada é enviado agora: a prévia abre para revisão e confirmação." />
    </form>
  );
}

/**
 * Requisição de compra aberta a partir da lista de insumos: os itens marcados já
 * vêm fixos (sem os seletores de tipo de e-mail e de categoria) e aqui só a
 * quantidade, o prazo e os anexos mudam.
 */
export function EmailPurchaseForm({
  action,
  typeSlug,
  typeLabel,
  items,
}: {
  action: (formData: FormData) => void | Promise<void>;
  typeSlug: string;
  typeLabel: string;
  items: RequestSupplyView[];
}) {
  const [needBy, setNeedBy] = useState<string>("disponibilidade");
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<number, number>>(() =>
    Object.fromEntries(items.map((item) => [item.id, 1])),
  );

  const totalQuantity = Object.values(quantities).reduce((sum, value) => sum + value, 0);

  function setQuantity(id: number, value: number) {
    setQuantities((current) => ({
      ...current,
      [id]: Math.max(1, Math.min(9999, value || 1)),
    }));
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="tipo" value={typeSlug} />

      <div>
        <div className="mb-1.5 flex flex-wrap items-end justify-between gap-2">
          <span className={labelClass}>
            Itens da requisição{" "}
            <span className="font-normal text-slate-500">
              · {items.length} item(ns) · {totalQuantity} unidade(s)
            </span>
          </span>
          <span className="text-xs text-slate-500">
            Modelo: <span className="font-medium text-slate-700">{typeLabel}</span>
          </span>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <SupplyColumnsHeader withCheckbox={false} />
          <div className="divide-y divide-slate-100">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-2 px-2.5 py-1.5">
              <input type="hidden" name="insumo" value={item.id} />
              <div className="min-w-0 flex-1 text-xs leading-tight">
                <span className="block truncate font-medium text-slate-800" title={item.name}>
                  {item.name}
                </span>
                <span className="block truncate text-[11px] text-slate-500">
                  {item.model ? `${item.model} · ` : ""}
                  {item.unitLabel}
                </span>
              </div>
              <StockCells supply={item} />
              <input
                type="number"
                name={`qtd_${item.id}`}
                min={1}
                max={9999}
                value={quantities[item.id] ?? 1}
                onChange={(event) => setQuantity(item.id, Number(event.target.value))}
                aria-label={`Quantidade de ${item.name}`}
                className={QUANTITY_INPUT}
              />
            </div>
          ))}
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Os itens vieram da lista de insumos e já estão fixos: ajuste apenas a quantidade.
        </p>
      </div>

      <NeedFieldset needBy={needBy} onChange={setNeedBy} idPrefix="compra" />
      <AttachmentField fileNames={fileNames} onChange={setFileNames} idPrefix="compra" />
      <SubmitBar note="A requisição gera uma prévia para revisão antes de qualquer envio." />
    </form>
  );
}
