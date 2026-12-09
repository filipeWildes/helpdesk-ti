"use client";

import { UserPicker, type UserPickerOption } from "./user-picker";
import { inputClass, labelClass } from "./ui";

export interface MovementEquipmentOption {
  id: number;
  name: string;
  detail?: string;
}

/**
 * Campos exclusivos das movimentações de insumos de informática: o item sai do
 * estoque direcionado a um setor, a um usuário e ao equipamento em que será usado
 * (por exemplo, um mouse entregue ao setor financeiro para o notebook de alguém).
 */
export function ItMovementFields({
  sectors,
  users,
  equipments,
  idPrefix = "it",
}: {
  sectors: Array<{ id: number; name: string }>;
  users: UserPickerOption[];
  equipments: MovementEquipmentOption[];
  idPrefix?: string;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor={`${idPrefix}-sector`}>
            Setor de destino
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
        <UserPicker
          name="requester_id"
          label="Usuário destinatário"
          options={users}
          fieldId={`${idPrefix}-requester`}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor={`${idPrefix}-equipment`}>
          Equipamento de destino
        </label>
        <select
          id={`${idPrefix}-equipment`}
          name="equipment_id"
          defaultValue=""
          className={inputClass}
        >
          <option value="">Não vincular</option>
          {equipments.map((equipment) => (
            <option key={equipment.id} value={equipment.id}>
              {equipment.name}
              {equipment.detail ? ` · ${equipment.detail}` : ""}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">
          Equipamento em que o insumo será instalado ou usado. O vínculo aparece no histórico da
          movimentação.
        </p>
      </div>
    </div>
  );
}
