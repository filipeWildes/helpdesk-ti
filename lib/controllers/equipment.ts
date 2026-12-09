"use server";

/**
 * Ações de equipamentos (cadastro, edição e exclusão).
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "../auth";
import { branchScope, canAccessBranch } from "../branch-scope";
import { getDb } from "../db";
import { logActivity } from "../activity";
import { removeUpload, savePhoto } from "../uploads";
import {
  EQUIPMENT_STATUSES,
  EQUIPMENT_TYPES,
  MONITOR_EQUIPMENT_TYPES,
  NETWORK_EQUIPMENT_TYPES,
  OTHER_EQUIPMENT_TYPES,
} from "../types";
import { EQUIPMENT_CATEGORY_PATHS, EQUIPMENT_PATH } from "../routes";
import { saveCustomFieldValues, validateCustomFields } from "./support";

function equipmentCategoryFrom(
  value: FormDataEntryValue | null,
): keyof typeof EQUIPMENT_CATEGORY_PATHS {
  const categories = Object.keys(EQUIPMENT_CATEGORY_PATHS) as Array<
    keyof typeof EQUIPMENT_CATEGORY_PATHS
  >;
  return categories.find((category) => category === value) ?? "outro";
}

function equipmentTypeValue(
  category: keyof typeof EQUIPMENT_CATEGORY_PATHS,
  value: FormDataEntryValue | null,
): string {
  if (
    EQUIPMENT_TYPES.some((type) => type.value === value) ||
    OTHER_EQUIPMENT_TYPES.some((type) => type.value === value) ||
    MONITOR_EQUIPMENT_TYPES.some((type) => type.value === value) ||
    NETWORK_EQUIPMENT_TYPES.some((type) => type.value === value)
  ) {
    return String(value);
  }
  if (category === "computador") return "notebook";
  if (category === "smartphone") return "celular";
  if (category === "monitor") return "monitores";
  if (category === "rede") return "rede";
  return "outro";
}

function equipmentStatusValue(value: FormDataEntryValue | null): string {
  return EQUIPMENT_STATUSES.some((status) => status.value === value) ? String(value) : "livre";
}

function equipmentField(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/**
 * Filial validada pelo escopo do usuário: o técnico só cadastra e altera
 * equipamentos das filiais pelas quais responde; sem escolha, usa a principal.
 */
function scopedBranchId(
  user: { id: number; role: string },
  value: FormDataEntryValue | null,
  backPath: string,
): number | null {
  const branchId = Number(value ?? 0) || null;
  if (user.role !== "agente") return branchId;
  const allowed = branchScope(user as { id: number; role: "agente" }) ?? [];
  const final = branchId ?? allowed[0] ?? null;
  if (!final || !allowed.includes(final)) redirect(`${backPath}?erro=permissao`);
  return final;
}

export async function createEquipmentAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const category = equipmentCategoryFrom(formData.get("category"));
  const path = EQUIPMENT_CATEGORY_PATHS[category];
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) redirect(`${path}?erro=dados`);

  const userId = Number(formData.get("user_id") ?? 0) || null;
  const sectorId = Number(formData.get("sector_id") ?? 0) || null;
  const branchId = scopedBranchId(admin, formData.get("branch_id"), path);

  validateCustomFields("equipamento", formData, path);
  const db = getDb();
  const photoPath = (await savePhoto(formData.get("photo"))) ?? "";
  const created = db
    .prepare(
      `INSERT INTO equipment (
         category, name, asset_tag, type, brand, model, serial, location, user_id, sector_id,
         branch_id, status, processor, cpu_frequency, generation, ram, ram_type, storage_type,
         storage_gb, phone_number, contact_email, imei1, imei2, notes, photo_path, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      category,
      name,
      equipmentField(formData, "asset_tag"),
      equipmentTypeValue(category, formData.get("type")),
      equipmentField(formData, "brand"),
      equipmentField(formData, "model"),
      equipmentField(formData, "serial"),
      equipmentField(formData, "location"),
      userId,
      sectorId,
      branchId,
      equipmentStatusValue(formData.get("status")),
      equipmentField(formData, "processor"),
      equipmentField(formData, "cpu_frequency"),
      equipmentField(formData, "generation"),
      equipmentField(formData, "ram"),
      equipmentField(formData, "ram_type"),
      equipmentField(formData, "storage_type"),
      equipmentField(formData, "storage_gb"),
      equipmentField(formData, "phone_number"),
      equipmentField(formData, "contact_email"),
      equipmentField(formData, "imei1"),
      equipmentField(formData, "imei2"),
      equipmentField(formData, "notes"),
      photoPath,
      new Date().toISOString(),
    );

  saveCustomFieldValues(
    db,
    "equipamento",
    "equipment_field_values",
    "equipment_id",
    Number(created.lastInsertRowid),
    formData,
  );

  logActivity({
    kind: "equipamento",
    action: "Cadastro",
    summary: `Equipamento cadastrado: ${name}`,
    detail: [
      `Categoria: ${category}`,
      equipmentField(formData, "asset_tag") ? `Patrimônio: ${equipmentField(formData, "asset_tag")}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: Number(created.lastInsertRowid),
    equipmentName: name,
  });

  revalidatePath(EQUIPMENT_PATH);
  revalidatePath(path);
  redirect(`${path}?ok=salvo`);
}

export async function updateEquipmentAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const id = Number(formData.get("equipment_id") ?? 0);
  const db = getDb();
  const current = db
    .prepare("SELECT * FROM equipment WHERE id = ?")
    .get(id) as
    | (Record<string, string | number | null> & {
        category: keyof typeof EQUIPMENT_CATEGORY_PATHS;
        photo_path: string;
        branch_id: number | null;
      })
    | undefined;
  const category = current?.category ?? equipmentCategoryFrom(formData.get("category"));
  const path = EQUIPMENT_CATEGORY_PATHS[category];
  const name = String(formData.get("name") ?? "").trim();
  if (!id || name.length < 2) redirect(`${path}?erro=dados`);
  if (!canAccessBranch(admin, current?.branch_id)) redirect(`${path}?erro=permissao`);

  const userId = Number(formData.get("user_id") ?? 0) || null;
  const sectorId = Number(formData.get("sector_id") ?? 0) || null;
  const branchId = scopedBranchId(admin, formData.get("branch_id"), path);

  validateCustomFields("equipamento", formData, path);
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  const photoPath = uploadedPhoto ?? (removePhoto ? "" : (current?.photo_path ?? ""));
  if ((uploadedPhoto || removePhoto) && current?.photo_path) removeUpload(current.photo_path);
  // Valores novos reunidos antes do UPDATE: além de gravar, eles permitem registrar
  // no log exatamente quais campos mudaram nesta edição.
  const nextValues = {
    category,
    name,
    asset_tag: equipmentField(formData, "asset_tag"),
    type: equipmentTypeValue(category, formData.get("type")),
    brand: equipmentField(formData, "brand"),
    model: equipmentField(formData, "model"),
    serial: equipmentField(formData, "serial"),
    location: equipmentField(formData, "location"),
    user_id: userId,
    sector_id: sectorId,
    branch_id: branchId,
    status: equipmentStatusValue(formData.get("status")),
    processor: equipmentField(formData, "processor"),
    cpu_frequency: equipmentField(formData, "cpu_frequency"),
    generation: equipmentField(formData, "generation"),
    ram: equipmentField(formData, "ram"),
    ram_type: equipmentField(formData, "ram_type"),
    storage_type: equipmentField(formData, "storage_type"),
    storage_gb: equipmentField(formData, "storage_gb"),
    phone_number: equipmentField(formData, "phone_number"),
    contact_email: equipmentField(formData, "contact_email"),
    imei1: equipmentField(formData, "imei1"),
    imei2: equipmentField(formData, "imei2"),
    notes: equipmentField(formData, "notes"),
    photo_path: photoPath,
  };

  const fieldLabels: Array<[keyof typeof nextValues, string]> = [
    ["name", "Nome"],
    ["category", "Categoria"],
    ["asset_tag", "Patrimônio"],
    ["type", "Tipo"],
    ["brand", "Marca"],
    ["model", "Modelo"],
    ["serial", "Nº de série"],
    ["location", "Local"],
    ["user_id", "Responsável"],
    ["sector_id", "Setor"],
    ["branch_id", "Filial"],
    ["status", "Status"],
    ["processor", "Processador"],
    ["cpu_frequency", "Frequência"],
    ["generation", "Geração"],
    ["ram", "Memória"],
    ["ram_type", "Tipo de memória"],
    ["storage_type", "Armazenamento"],
    ["storage_gb", "Capacidade"],
    ["phone_number", "Telefone"],
    ["contact_email", "E-mail de contato"],
    ["imei1", "IMEI 1"],
    ["imei2", "IMEI 2"],
    ["notes", "Observação"],
    ["photo_path", "Foto"],
  ];
  const changes = fieldLabels
    .filter(([key]) => String(current?.[key] ?? "") !== String(nextValues[key] ?? ""))
    .map(([key, label]) => {
      if (key === "user_id" || key === "sector_id" || key === "branch_id") return label;
      if (key === "photo_path") return nextValues.photo_path ? "Foto" : "Foto removida";
      const before = String(current?.[key] ?? "").trim();
      const after = String(nextValues[key] ?? "").trim();
      return `${label}: ${before || "—"} → ${after || "—"}`;
    });

  db.prepare(
    `UPDATE equipment
        SET category = ?, name = ?, asset_tag = ?, type = ?, brand = ?, model = ?, serial = ?,
            location = ?, user_id = ?, sector_id = ?, branch_id = ?, status = ?, processor = ?,
            cpu_frequency = ?, generation = ?, ram = ?, ram_type = ?, storage_type = ?, storage_gb = ?,
            phone_number = ?, contact_email = ?, imei1 = ?, imei2 = ?, notes = ?, photo_path = ?
      WHERE id = ?`,
  ).run(
    nextValues.category,
    nextValues.name,
    nextValues.asset_tag,
    nextValues.type,
    nextValues.brand,
    nextValues.model,
    nextValues.serial,
    nextValues.location,
    nextValues.user_id,
    nextValues.sector_id,
    nextValues.branch_id,
    nextValues.status,
    nextValues.processor,
    nextValues.cpu_frequency,
    nextValues.generation,
    nextValues.ram,
    nextValues.ram_type,
    nextValues.storage_type,
    nextValues.storage_gb,
    nextValues.phone_number,
    nextValues.contact_email,
    nextValues.imei1,
    nextValues.imei2,
    nextValues.notes,
    nextValues.photo_path,
    id,
  );

  saveCustomFieldValues(
    db,
    "equipamento",
    "equipment_field_values",
    "equipment_id",
    id,
    formData,
  );

  logActivity({
    kind: "equipamento",
    action: "Edição",
    summary: `Equipamento atualizado: ${name}`,
    detail: changes.length
      ? `${changes.slice(0, 6).join(" · ")}${changes.length > 6 ? ` · +${changes.length - 6}` : ""}`
      : "Nenhum campo alterado",
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: id,
    equipmentName: name,
  });

  revalidatePath(EQUIPMENT_PATH);
  revalidatePath(path);
  redirect(`${path}?ok=salvo`);
}

export async function deleteEquipmentAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const id = Number(formData.get("equipment_id") ?? 0);
  if (!id) redirect(EQUIPMENT_PATH);

  const db = getDb();
  const row = db
    .prepare("SELECT category, name, asset_tag, branch_id FROM equipment WHERE id = ?")
    .get(id) as
    | {
        category: keyof typeof EQUIPMENT_CATEGORY_PATHS;
        name: string;
        asset_tag: string;
        branch_id: number | null;
      }
    | undefined;
  const path = row ? EQUIPMENT_CATEGORY_PATHS[row.category] : EQUIPMENT_PATH;
  const returnPath = path;
  if (!canAccessBranch(admin, row?.branch_id)) redirect(`${path}?erro=permissao`);

  // Registros com vínculos não são excluídos: o equipamento deve ser descartado/desativado.
  const links = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tickets WHERE equipment_id = ?)
            + (SELECT COUNT(*) FROM print_supply_movements WHERE printer_id = ?)
            + (SELECT COUNT(*) FROM print_supply_movements WHERE equipment_id = ?) AS total`,
    )
    .get(id, id, id) as { total: number };
  if (links.total > 0) redirect(`${returnPath}?erro=em_uso`);

  db.prepare("DELETE FROM equipment WHERE id = ?").run(id);

  logActivity({
    kind: "equipamento",
    action: "Exclusão",
    summary: `Equipamento excluído: ${row?.name ?? `#${id}`}`,
    detail: row?.asset_tag ? `Patrimônio: ${row.asset_tag}` : "",
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: id,
    equipmentName: row?.name ?? "",
  });

  revalidatePath(EQUIPMENT_PATH);
  revalidatePath(path);
  redirect(returnPath);
}

/* ------------------------------------------------------------------ *
 * Painel personalizável
 * ------------------------------------------------------------------ */
