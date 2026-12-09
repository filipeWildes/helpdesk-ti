"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { inputClass, labelClass } from "./ui";

export interface UserPickerOption {
  id: number;
  name: string;
  /** Login mostrado ao lado do nome; pode faltar em listas reduzidas. */
  login?: string | null;
  /** Texto auxiliar (setor ou papel) mostrado ao lado do login. */
  detail?: string | null;
}

/**
 * Seletor de usuário com busca: digite parte do nome ou do login para filtrar.
 * O valor enviado ao formulário é o id do usuário escolhido, em um campo oculto.
 *
 * Use `allowClear` para permitir deixar o campo vazio (ex.: “Sem responsável”),
 * `excludeIds` para esconder quem já foi escolhido em outro campo da mesma tela
 * e `fieldId` para dar um id único quando o mesmo `name` se repete.
 */
export function UserPicker({
  name,
  label,
  hint,
  options,
  defaultValue,
  value,
  onChange,
  allowClear = false,
  required = false,
  clearLabel = "Nenhum (limpar seleção)",
  excludeIds,
  fieldId,
  formId,
}: {
  name: string;
  label: string;
  hint?: string;
  options: UserPickerOption[];
  defaultValue?: number | null;
  /** Valor controlado pelo formulário; sem ele o seletor guarda o próprio estado. */
  value?: number | null;
  onChange?: (id: number | null) => void;
  allowClear?: boolean;
  /** Mostra o asterisco de campo obrigatório no rótulo. */
  required?: boolean;
  /** Texto da opção que limpa a seleção, quando `allowClear` está ativo. */
  clearLabel?: string;
  excludeIds?: number[];
  /** Base dos ids do HTML; padrão é o `name`. */
  fieldId?: string;
  /** Id do formulário que recebe o valor quando o seletor fica fora dele. */
  formId?: string;
}) {
  const [internalId, setInternalId] = useState<number | null>(defaultValue ?? null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const controlled = value !== undefined;
  const selectedId = controlled ? (value ?? null) : internalId;
  const choose = (id: number | null) => {
    if (!controlled) setInternalId(id);
    onChange?.(id);
    setQuery("");
    setOpen(false);
  };

  const baseId = fieldId ?? name;
  const excluded = new Set(excludeIds ?? []);
  const available = excluded.size ? options.filter((option) => !excluded.has(option.id)) : options;
  const selected = available.find((option) => option.id === selectedId);
  const term = query.trim().toLowerCase();
  const matches = (
    term
      ? available.filter(
          (option) =>
            option.name.toLowerCase().includes(term) ||
            (option.login ?? "").toLowerCase().includes(term),
        )
      : available
  ).slice(0, 50);

  // Fecha a lista ao clicar fora do campo.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <label className={labelClass} htmlFor={`${baseId}-search`}>
        {label}
        {required ? <span className="text-rose-600"> *</span> : null}
      </label>
      <input type="hidden" name={name} form={formId} value={selectedId ?? ""} />
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            id={`${baseId}-search`}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={`${baseId}-list`}
            autoComplete="off"
            spellCheck={false}
            placeholder="Digite o nome ou o login…"
            value={open ? query : selected ? selected.name : ""}
            onFocus={() => {
              setOpen(true);
              setQuery("");
            }}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(false);
            }}
            className={inputClass}
          />
          {open ? (
            <ul
              id={`${baseId}-list`}
              role="listbox"
              className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
            >
              {allowClear ? (
                <li>
                  <button
                    type="button"
                    role="option"
                    aria-selected={false}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(null)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-500 transition hover:bg-slate-50"
                  >
                    <Icon name="fechar" className="h-3.5 w-3.5" />
                    {clearLabel}
                  </button>
                </li>
              ) : null}
              {matches.length ? (
                matches.map((option) => (
                  <li key={option.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={option.id === selectedId}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(option.id)}
                      className={`flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left transition hover:bg-indigo-50 ${
                        option.id === selectedId ? "bg-indigo-50/70" : ""
                      }`}
                    >
                      <span className="w-full truncate text-sm font-medium text-slate-800">
                        {option.name}
                      </span>
                      {option.login || option.detail ? (
                        <span className="w-full truncate font-mono text-[11px] text-slate-500">
                          {option.login ?? ""}
                          {option.login && option.detail ? " · " : ""}
                          {option.detail ?? ""}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-3 py-2 text-xs text-slate-500">Nenhum usuário encontrado.</li>
              )}
            </ul>
          ) : null}
        </div>
        {allowClear && selectedId != null ? (
          <button
            type="button"
            onClick={() => choose(null)}
            title={clearLabel}
            aria-label={clearLabel}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
          >
            <Icon name="fechar" className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}
