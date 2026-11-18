import {
  SUPPLY_CATEGORIES,
  SUPPLY_UNITS,
  type FormFieldRow,
  type PrintSupplyRow,
} from "@/lib/types";
import { inputClass, labelClass } from "./ui";
import { PhotoField } from "./photo-field";

/** Campos do insumo na ordem e visibilidade definidas pelo construtor de formulário. */
export function SupplyFormFields({
  fields,
  supply,
  values,
}: {
  fields: FormFieldRow[];
  supply?: PrintSupplyRow;
  values: Record<number, string>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <PhotoField
        id={`supply-photo-${supply?.id ?? "novo"}`}
        currentPath={supply?.photo_path}
        alt={supply?.name ?? "Foto do insumo"}
        label="Foto do insumo"
      />
      {fields
        .filter((field) => field.visible === 1)
        .map((field) => {
          const id = `supply-field-${field.id}`;
          const required = field.required === 1;
          const custom = values[field.id] ?? "";

          return (
            <div key={field.id} className={field.width === "full" ? "sm:col-span-2" : ""}>
              <label className={labelClass} htmlFor={id}>
                {field.label}
                {required ? <span className="text-rose-600"> *</span> : null}
              </label>

              {field.field_key === "category" ? (
                <select
                  id={id}
                  name="category"
                  defaultValue={supply?.category ?? "toner"}
                  className={inputClass}
                >
                  {SUPPLY_CATEGORIES.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              ) : field.field_key === "unit" ? (
                <select
                  id={id}
                  name="unit"
                  defaultValue={supply?.unit ?? "unidade"}
                  className={inputClass}
                >
                  {SUPPLY_UNITS.map((unit) => (
                    <option key={unit.value} value={unit.value}>
                      {unit.label}
                    </option>
                  ))}
                </select>
              ) : field.field_key === "min_stock" ? (
                <input
                  id={id}
                  name="min_stock"
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={supply?.min_stock ?? 0}
                  className={inputClass}
                />
              ) : field.field_key === "notes" ? (
                <textarea
                  id={id}
                  name="notes"
                  rows={2}
                  defaultValue={supply?.notes}
                  className={`${inputClass} resize-y`}
                />
              ) : field.system === 1 ? (
                <input
                  id={id}
                  name={field.field_key}
                  defaultValue={
                    (supply?.[
                      field.field_key as keyof PrintSupplyRow
                    ] as string | undefined) ?? ""
                  }
                  required={required}
                  placeholder={field.placeholder || undefined}
                  className={inputClass}
                />
              ) : field.field_type === "textarea" ? (
                <textarea
                  id={id}
                  name={field.field_key}
                  rows={3}
                  defaultValue={custom}
                  required={required}
                  placeholder={field.placeholder || undefined}
                  className={`${inputClass} resize-y`}
                />
              ) : field.field_type === "select" ? (
                <select
                  id={id}
                  name={field.field_key}
                  defaultValue={custom}
                  required={required}
                  className={inputClass}
                >
                  <option value="">Selecione</option>
                  {field.options
                    .split("\n")
                    .map((option) => option.trim())
                    .filter(Boolean)
                    .map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                </select>
              ) : (
                <input
                  id={id}
                  name={field.field_key}
                  type={field.field_type === "number" ? "number" : field.field_type === "date" ? "date" : "text"}
                  defaultValue={custom}
                  required={required}
                  placeholder={field.placeholder || undefined}
                  className={inputClass}
                />
              )}
            </div>
          );
        })}
    </div>
  );
}
