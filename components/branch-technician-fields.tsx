"use client";

import { useState } from "react";
import { UserPicker, type UserPickerOption } from "./user-picker";
import { Icon } from "./icons";

/**
 * Técnicos responsáveis da filial: começa com um seletor e o botão “+” habilita
 * mais um abaixo. Todos enviam o mesmo campo `technician_id`; o primeiro da lista
 * é o responsável principal (recebe os chamados da filial automaticamente).
 */
export function BranchTechnicianFields({
  id,
  staff,
  initialIds = [],
}: {
  id: string;
  /** Técnicos disponíveis; o login é opcional nas listas reduzidas. */
  staff: UserPickerOption[];
  initialIds?: number[];
}) {
  const [selected, setSelected] = useState<Array<number | null>>(
    initialIds.length ? initialIds : [null],
  );

  const change = (index: number, value: number | null) =>
    setSelected((current) => current.map((item, position) => (position === index ? value : item)));

  const add = () => setSelected((current) => [...current, null]);

  const remove = (index: number) =>
    setSelected((current) => current.filter((_, position) => position !== index));

  return (
    <div className="space-y-2">
      {selected.map((value, index) => (
        <div key={index}>
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <UserPicker
                name="technician_id"
                fieldId={`branch-tech-${id}-${index}`}
                label={index === 0 ? "Técnico responsável" : `Técnico responsável ${index + 1}`}
                options={staff}
                value={value}
                onChange={(next) => change(index, next)}
                allowClear
                clearLabel="Sem técnico responsável"
                excludeIds={selected
                  .filter((item, position) => position !== index && item != null)
                  .map((item) => item as number)}
              />
            </div>
            {index > 0 ? (
              <button
                type="button"
                onClick={() => remove(index)}
                title="Remover técnico responsável"
                aria-label="Remover técnico responsável"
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
        Adicionar técnico responsável
      </button>

      <p className="text-xs text-slate-500">
        Os chamados abertos por usuários desta filial são atribuídos ao primeiro técnico da lista;
        os demais ficam como responsáveis adicionais.
      </p>
    </div>
  );
}
