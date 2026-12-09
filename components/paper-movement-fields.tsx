"use client";

import { useEffect, useState } from "react";
import { UserPicker, type UserPickerOption } from "./user-picker";
import { inputClass, labelClass } from "./ui";

/**
 * Campos exclusivos das movimentações de papel A4: setor e usuário que
 * solicitaram a resma e a data efetiva da movimentação (sugerida com hoje).
 *
 * Na tela de movimentações o insumo é escolhido num select, então os campos
 * aparecem e somem conforme a categoria do insumo selecionado. Na lista de
 * insumos o insumo já é conhecido e os campos ficam sempre visíveis.
 */
export function PaperMovementFields({
  sectors,
  users,
  defaultDate,
  idPrefix = "paper",
  supplySelectId,
  paperSupplyIds,
}: {
  sectors: Array<{ id: number; name: string }>;
  users: UserPickerOption[];
  /** Data sugerida no campo (AAAA-MM-DD). */
  defaultDate: string;
  idPrefix?: string;
  /** Id do select de insumo que define a visibilidade dos campos. */
  supplySelectId?: string;
  /** Insumos que são papel A4, quando os campos dependem do select. */
  paperSupplyIds?: number[];
}) {
  const [visible, setVisible] = useState(!supplySelectId);

  useEffect(() => {
    if (!supplySelectId) {
      setVisible(true);
      return;
    }
    const select = document.getElementById(supplySelectId) as HTMLSelectElement | null;
    if (!select) return;
    const paper = new Set(paperSupplyIds ?? []);
    const sync = () => setVisible(paper.has(Number(select.value)));
    sync();
    select.addEventListener("change", sync);
    return () => select.removeEventListener("change", sync);
  }, [supplySelectId, paperSupplyIds]);

  if (!visible) return null;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor={`${idPrefix}-sector`}>
            Setor solicitante
          </label>
          <select
            id={`${idPrefix}-sector`}
            name="sector_id"
            defaultValue=""
            className={inputClass}
          >
            <option value="">Não informado</option>
            {sectors.map((sector) => (
              <option key={sector.id} value={sector.id}>
                {sector.name}
              </option>
            ))}
          </select>
        </div>
        <UserPicker name="requester_id" label="Usuário solicitante" options={users} />
      </div>
      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-moved-at`}>
          Data da movimentação
        </label>
        <input
          id={`${idPrefix}-moved-at`}
          name="moved_at"
          type="date"
          defaultValue={defaultDate}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-slate-500">
          Data em que a resma foi entregue de fato. O registro da movimentação usa a data e a hora
          atuais e não pode ser alterado.
        </p>
      </div>
    </div>
  );
}
