"use client";

import { useState } from "react";
import { inputClass, labelClass } from "./ui";
import { Icon } from "./icons";

/**
 * Filiais do setor: começa com um seletor e o botão “+” habilita mais um abaixo. Todos
 * enviam o mesmo campo `branch_id`; a primeira filial é a principal do setor.
 */
export function SectorBranchFields({
  id,
  branches,
  initialIds = [],
  defaultBranchId = "",
}: {
  id: string;
  branches: Array<{ id: number; name: string; city_name: string }>;
  initialIds?: number[];
  defaultBranchId?: string;
}) {
  const [selected, setSelected] = useState<string[]>(
    initialIds.length ? initialIds.map(String) : [defaultBranchId],
  );

  const change = (index: number, value: string) =>
    setSelected((current) => current.map((item, position) => (position === index ? value : item)));

  const add = () => setSelected((current) => [...current, ""]);

  const remove = (index: number) =>
    setSelected((current) => current.filter((_, position) => position !== index));

  return (
    <div className="space-y-2">
      {selected.map((value, index) => (
        <div key={index}>
          <label className={labelClass} htmlFor={`sector-branch-${id}-${index}`}>
            {index === 0 ? "Filial" : `Filial ${index + 1}`}
          </label>
          <div className="flex items-center gap-2">
            <select
              id={`sector-branch-${id}-${index}`}
              name="branch_id"
              value={value}
              onChange={(event) => change(index, event.target.value)}
              className={inputClass}
            >
              <option value="">Sem filial</option>
              {branches.map((branch) => (
                <option
                  key={branch.id}
                  value={branch.id}
                  disabled={selected.some(
                    (item, position) => position !== index && item === String(branch.id),
                  )}
                >
                  {branch.city_name} · {branch.name}
                </option>
              ))}
            </select>
            {index > 0 ? (
              <button
                type="button"
                onClick={() => remove(index)}
                title="Remover filial"
                aria-label="Remover filial"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
              >
                <Icon name="fechar" className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={add}
        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
      >
        <Icon name="novo" className="h-3.5 w-3.5" />
        Adicionar filial
      </button>

      <p className="text-xs text-slate-500">
        O setor fica disponível nas filiais escolhidas; a primeira da lista é a principal. Opcional.
      </p>
    </div>
  );
}
