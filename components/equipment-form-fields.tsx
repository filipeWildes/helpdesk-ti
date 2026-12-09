import {
  EQUIPMENT_STATUSES,
  EQUIPMENT_TYPES,
  MONITOR_EQUIPMENT_TYPES,
  NETWORK_EQUIPMENT_TYPES,
  OTHER_EQUIPMENT_TYPES,
  type BranchRow,
  type EquipmentCategory,
  type EquipmentRow,
  type FormFieldRow,
  type SectorRow,
  type UserRow,
} from "@/lib/types";
import { inputClass, labelClass } from "./ui";
import { PhotoField } from "./photo-field";
import { UserPicker } from "./user-picker";

const COMPUTER_TYPES = EQUIPMENT_TYPES.filter(
  (type) => type.value === "notebook" || type.value === "desktop",
);
const STORAGE_TYPES = ["SSD", "HDD", "NVMe"];
const ASSIGNMENT_KEYS = new Set(["user_id", "sector_id"]);

const sectionTitles: Record<EquipmentCategory, string> = {
  computador: "Dados do computador",
  smartphone: "Dados do smartphone/tablet",
  monitor: "Dados da TV/monitor",
  rede: "Dados de rede",
  outro: "Dados do item",
};

function ExtraText({
  name,
  label,
  value,
  placeholder,
  type = "text",
}: {
  name: string;
  label: string;
  value?: string;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div>
      <label className={labelClass} htmlFor={`extra-${name}`}>
        {label}
      </label>
      <input
        id={`extra-${name}`}
        name={name}
        type={type}
        defaultValue={value ?? ""}
        placeholder={placeholder}
        className={inputClass}
      />
    </div>
  );
}

/**
 * Campos do equipamento por categoria. Primeiro ficam os dados físicos do item,
 * depois responsável/setor e, por último, as observações.
 */
export function EquipmentFormFields({
  category,
  fields,
  equipment,
  values,
  users,
  sectors,
  branches,
}: {
  category: EquipmentCategory;
  fields: FormFieldRow[];
  equipment?: EquipmentRow;
  values: Record<number, string>;
  users: UserRow[];
  sectors: SectorRow[];
  branches: BranchRow[];
}) {
  // Categorias com tipo único (smartphone, TV/monitor e rede) não pedem o tipo no formulário.
  const hiddenForCategory = new Set<string>();
  if (category === "smartphone") {
    hiddenForCategory.add("type");
    hiddenForCategory.add("location");
  }
  if (category === "monitor" || category === "rede") hiddenForCategory.add("type");

  const visibleFields = fields.filter(
    (field) => field.visible === 1 && !hiddenForCategory.has(field.field_key),
  );
  const physicalFields = visibleFields.filter(
    (field) => !ASSIGNMENT_KEYS.has(field.field_key) && field.field_key !== "notes",
  );
  const assignmentFields = visibleFields.filter((field) => ASSIGNMENT_KEYS.has(field.field_key));
  const notesField = visibleFields.find((field) => field.field_key === "notes");

  const typeOptions =
    category === "computador"
      ? COMPUTER_TYPES
      : category === "monitor"
        ? MONITOR_EQUIPMENT_TYPES
        : category === "rede"
          ? NETWORK_EQUIPMENT_TYPES
          : category === "outro"
            ? OTHER_EQUIPMENT_TYPES
            : EQUIPMENT_TYPES;
  const defaultType =
    category === "computador"
      ? "notebook"
      : category === "smartphone"
        ? "celular"
        : category === "monitor"
          ? "monitores"
          : category === "rede"
            ? "rede"
            : "componentes";

  const renderField = (field: FormFieldRow) => {
    const id = `equipment-field-${field.id}`;
    const required = field.required === 1;
    const custom = values[field.id] ?? "";

    return (
      <div key={field.id} className={field.width === "full" ? "sm:col-span-2" : ""}>
        {field.field_key === "user_id" ? null : (
          <label className={labelClass} htmlFor={id}>
            {field.label}
            {required ? <span className="text-rose-600"> *</span> : null}
          </label>
        )}

        {field.field_key === "type" ? (
          <select
            id={id}
            name="type"
            defaultValue={equipment?.type ?? defaultType}
            className={inputClass}
          >
            {typeOptions.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        ) : field.field_key === "status" ? (
          <select
            id={id}
            name="status"
            defaultValue={equipment?.status ?? "livre"}
            className={inputClass}
          >
            {EQUIPMENT_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        ) : field.field_key === "user_id" ? (
          <UserPicker
            name="user_id"
            fieldId={id}
            label={field.label}
            required={required}
            options={users.map((user) => ({
              id: user.id,
              name: user.name,
              login: user.login,
              detail: user.sector_name,
            }))}
            defaultValue={equipment?.user_id ?? null}
            allowClear
            clearLabel="Sem responsável"
          />
        ) : field.field_key === "sector_id" ? (
          <select
            id={id}
            name="sector_id"
            defaultValue={equipment?.sector_id ? String(equipment.sector_id) : ""}
            className={inputClass}
          >
            <option value="">Sem setor</option>
            {sectors.map((sector) => (
              <option key={sector.id} value={sector.id}>
                {sector.name}
              </option>
            ))}
          </select>
        ) : field.field_key === "notes" ? (
          <textarea
            id={id}
            name="notes"
            rows={3}
            defaultValue={equipment?.notes}
            className={`${inputClass} resize-y`}
          />
        ) : field.system === 1 ? (
          <input
            id={id}
            name={field.field_key}
            defaultValue={
              (equipment?.[field.field_key as keyof EquipmentRow] as string | undefined) ?? ""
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
  };

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-3 border-b border-slate-200 pb-2">
          <h3 className="text-sm font-semibold text-slate-800">{sectionTitles[category]}</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Identificação, patrimônio e características físicas do item.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <PhotoField
            id={`equipment-photo-${equipment?.id ?? "novo"}`}
            currentPath={equipment?.photo_path}
            alt={equipment?.name ?? "Foto do equipamento"}
            label="Foto do equipamento"
          />
          {physicalFields.map(renderField)}

          {category === "computador" ? (
            <>
              <ExtraText
                name="processor"
                label="Processador"
                value={equipment?.processor}
                placeholder="Ex.: Intel Core i5"
              />
              <ExtraText
                name="cpu_frequency"
                label="Frequência"
                value={equipment?.cpu_frequency}
                placeholder="Ex.: 2.4 GHz"
              />
              <ExtraText
                name="generation"
                label="Geração"
                value={equipment?.generation}
                placeholder="Ex.: 11ª"
              />
              <ExtraText name="ram" label="RAM" value={equipment?.ram} placeholder="Ex.: 8 GB" />
              <ExtraText
                name="ram_type"
                label="DDR"
                value={equipment?.ram_type}
                placeholder="Ex.: DDR4"
              />
              <div>
                <label className={labelClass} htmlFor="extra-storage_type">
                  Tipo de armazenamento
                </label>
                <select
                  id="extra-storage_type"
                  name="storage_type"
                  defaultValue={equipment?.storage_type ?? ""}
                  className={inputClass}
                >
                  <option value="">Selecione</option>
                  {/* Valores antigos (ex.: eMMC) continuam visíveis até serem trocados. */}
                  {equipment?.storage_type && !STORAGE_TYPES.includes(equipment.storage_type) ? (
                    <option value={equipment.storage_type}>{equipment.storage_type}</option>
                  ) : null}
                  {STORAGE_TYPES.map((storage) => (
                    <option key={storage} value={storage}>
                      {storage}
                    </option>
                  ))}
                </select>
              </div>
              <ExtraText
                name="storage_gb"
                label="GB de armazenamento"
                value={equipment?.storage_gb}
                placeholder="Ex.: 512"
              />
            </>
          ) : null}

          {category === "smartphone" ? (
            <>
              <ExtraText
                name="phone_number"
                label="Número de telefone"
                value={equipment?.phone_number}
                placeholder="(11) 99999-0000"
                type="tel"
              />
              <ExtraText
                name="contact_email"
                label="G-mail"
                value={equipment?.contact_email}
                placeholder="usuario@gmail.com"
                type="email"
              />
              <ExtraText name="imei1" label="IMEI 1" value={equipment?.imei1} />
              <ExtraText name="imei2" label="IMEI 2" value={equipment?.imei2} />
            </>
          ) : null}
        </div>
      </section>

      {assignmentFields.length || notesField || branches.length ? (
        <section>
          <div className="mb-3 border-b border-slate-200 pb-2">
            <h3 className="text-sm font-semibold text-slate-800">Responsável e setor</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Vinculação do item e observações finais.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                className={labelClass}
                htmlFor={`equipment-branch-${equipment?.id ?? "novo"}`}
              >
                Filial
              </label>
              <select
                id={`equipment-branch-${equipment?.id ?? "novo"}`}
                name="branch_id"
                defaultValue={equipment?.branch_id ? String(equipment.branch_id) : ""}
                className={inputClass}
              >
                <option value="">Não informada</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.city_name} · {branch.name}
                  </option>
                ))}
              </select>
            </div>
            {assignmentFields.map(renderField)}
            {notesField ? (
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor={`equipment-field-${notesField.id}`}>
                  {notesField.label}
                </label>
                <textarea
                  id={`equipment-field-${notesField.id}`}
                  name="notes"
                  rows={3}
                  defaultValue={equipment?.notes}
                  placeholder={notesField.placeholder || "Informações adicionais sobre o equipamento"}
                  className={`${inputClass} resize-y`}
                />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
