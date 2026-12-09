"use server";

/**
 * Ações de impressoras, insumos e movimentações de estoque.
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
  ALL_SUPPLY_CATEGORIES,
  EQUIPMENT_STATUSES,
  MOVEMENT_KINDS,
  PRINTER_KINDS,
  formatDateOnly,
  supplyAreaFrom,
  supplyUnitsFor,
  todayDateValue,
  type SupplyArea,
  type SupplyCategory,
  type UserRow,
} from "../types";
import { EQUIPMENT_PATH, PRINTING_PATH, PRINTERS_PATH } from "../routes";
import { supplyAreaConfig as areaConfig } from "../supply-area";
import { saveCustomFieldValues, validateCustomFields } from "./support";

/**
 * Filial validada pelo escopo do usuário: o técnico só cadastra e altera itens das
 * filiais pelas quais responde; sem escolha, usa a principal dele.
 */
function scopedBranchId(
  user: UserRow,
  value: FormDataEntryValue | null,
  backPath: string,
): number | null {
  const branchId = Number(value ?? 0) || null;
  if (user.role !== "agente") return branchId;
  const allowed = branchScope(user) ?? [];
  const final = branchId ?? allowed[0] ?? null;
  if (!final || !allowed.includes(final)) redirect(`${backPath}?erro=permissao`);
  return final;
}

/** Volta para a tela de origem dentro da área do insumo (impressão ou informática). */
function supplyReturnPath(area: SupplyArea, formData: FormData): string {
  const config = areaConfig(area);
  const returnTo = formData.get("return_to");
  if (returnTo === "movimentacoes") return config.movementsPath;
  if (returnTo === "insumos") return config.listPath;
  return config.panelPath;
}

function revalidatePrinting() {
  revalidatePath(PRINTING_PATH);
  revalidatePath(EQUIPMENT_PATH);
  revalidatePath(PRINTERS_PATH);
  revalidatePath("/relatorios/insumos");
}

/** Revalida apenas as telas da área movimentada. */
function revalidateSupplyArea(area: SupplyArea) {
  const config = areaConfig(area);
  revalidatePath(config.panelPath);
  revalidatePath(config.listPath);
  revalidatePath(config.movementsPath);
  if (area === "impressao") revalidatePrinting();
}

function supplyStock(supplyId: number): number {
  const row = getDb()
    .prepare(
      `SELECT COALESCE(SUM(CASE kind WHEN 'entrada' THEN quantity ELSE -quantity END), 0) AS stock
         FROM print_supply_movements WHERE supply_id = ?`,
    )
    .get(supplyId) as { stock: number };
  return row.stock;
}

/** Situação da impressora: as mesmas categorias dos demais equipamentos. */
function parsePrinterStatus(formData: FormData): string {
  const value = formData.get("status");
  const found = EQUIPMENT_STATUSES.find((status) => status.value === value);
  if (found) return found.value;
  // Formulários antigos mandavam apenas o checkbox "active".
  return formData.get("active") ? "em_uso" : "descartado";
}

function parsePrinterKind(value: FormDataEntryValue | null) {
  return PRINTER_KINDS.find((kind) => kind.value === value)?.value ?? null;
}

function parseSupplyCategory(area: SupplyArea, value: FormDataEntryValue | null) {
  // Categorias retiradas do cadastro continuam aceitas em registros antigos.
  return ALL_SUPPLY_CATEGORIES.find((category) => category.value === value)?.value ?? null;
}

function parseSupplyUnit(area: SupplyArea, value: FormDataEntryValue | null) {
  return supplyUnitsFor(area).find((unit) => unit.value === value)?.value ?? null;
}

export async function createPrinterAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  const kind = parsePrinterKind(formData.get("printer_kind") ?? formData.get("kind"));
  if (name.length < 2 || !kind) redirect(`${PRINTERS_PATH}?erro=dados&modal=novo`);

  const exists = db
    .prepare(
      "SELECT id FROM equipment WHERE category = 'impressora' AND lower(name) = lower(?)",
    )
    .get(name) as { id: number } | undefined;
  if (exists) redirect(`${PRINTERS_PATH}?erro=duplicado&modal=novo`);

  validateCustomFields("impressora", formData, PRINTERS_PATH);
  const photoPath = (await savePhoto(formData.get("photo"))) ?? "";
  const branchId = scopedBranchId(admin, formData.get("branch_id"), PRINTERS_PATH);
  const created = db
    .prepare(
      `INSERT INTO equipment (category, printer_kind, name, asset_tag, type, brand, model, location, status, branch_id, notes, photo_path, created_at)
       VALUES ('impressora', ?, ?, ?, 'impressora', ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      kind,
      name,
      String(formData.get("asset_tag") ?? "").trim(),
      String(formData.get("brand") ?? "").trim(),
      String(formData.get("model") ?? "").trim(),
      String(formData.get("location") ?? "").trim(),
      parsePrinterStatus(formData),
      branchId,
      String(formData.get("notes") ?? "").trim(),
      photoPath,
      new Date().toISOString(),
    );

  saveCustomFieldValues(
    db,
    "impressora",
    "printer_field_values",
    "printer_id",
    Number(created.lastInsertRowid),
    formData,
  );

  logActivity({
    kind: "equipamento",
    action: "Cadastro",
    summary: `Impressora cadastrada: ${name}`,
    detail: `Patrimônio: ${String(formData.get("asset_tag") ?? "").trim() || "não informado"}`,
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: Number(created.lastInsertRowid),
    equipmentName: name,
  });

  revalidatePrinting();
  redirect(`${PRINTERS_PATH}?ok=salvo`);
}

export async function updatePrinterAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const db = getDb();
  const id = Number(formData.get("printer_id") ?? 0);
  const name = String(formData.get("name") ?? "").trim();
  const kind = parsePrinterKind(formData.get("printer_kind") ?? formData.get("kind"));
  if (!id || name.length < 2 || !kind) {
    redirect(`${PRINTERS_PATH}${id ? `?editar=${id}&erro=dados` : "?erro=dados&modal=novo"}`);
  }

  const exists = db
    .prepare(
      "SELECT id FROM equipment WHERE category = 'impressora' AND lower(name) = lower(?) AND id <> ?",
    )
    .get(name, id) as { id: number } | undefined;
  if (exists) redirect(`${PRINTERS_PATH}?editar=${id}&erro=duplicado`);

  validateCustomFields("impressora", formData, PRINTERS_PATH);
  const branchId = scopedBranchId(admin, formData.get("branch_id"), PRINTERS_PATH);
  const current = db
    .prepare("SELECT photo_path, branch_id FROM equipment WHERE id = ? AND category = 'impressora'")
    .get(id) as { photo_path: string; branch_id: number | null } | undefined;
  if (!canAccessBranch(admin, current?.branch_id)) redirect(`${PRINTERS_PATH}?erro=permissao`);
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  const photoPath = uploadedPhoto ?? (removePhoto ? "" : (current?.photo_path ?? ""));
  if ((uploadedPhoto || removePhoto) && current?.photo_path) removeUpload(current.photo_path);
  db.prepare(
    `UPDATE equipment
        SET printer_kind = ?, name = ?, asset_tag = ?, brand = ?, model = ?, location = ?, status = ?, branch_id = ?, notes = ?, photo_path = ?
      WHERE id = ? AND category = 'impressora'`,
  ).run(
    kind,
    name,
    String(formData.get("asset_tag") ?? "").trim(),
    String(formData.get("brand") ?? "").trim(),
    String(formData.get("model") ?? "").trim(),
    String(formData.get("location") ?? "").trim(),
    parsePrinterStatus(formData),
    branchId,
    String(formData.get("notes") ?? "").trim(),
    photoPath,
    id,
  );

  saveCustomFieldValues(db, "impressora", "printer_field_values", "printer_id", id, formData);

  logActivity({
    kind: "equipamento",
    action: "Edição",
    summary: `Impressora atualizada: ${name}`,
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: id,
    equipmentName: name,
  });

  revalidatePrinting();
  redirect(`${PRINTERS_PATH}?ok=salvo`);
}

export async function deletePrinterAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const id = Number(formData.get("printer_id") ?? 0);
  if (!id) redirect(PRINTERS_PATH);

  const db = getDb();
  const links = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tickets WHERE equipment_id = ?)
            + (SELECT COUNT(*) FROM print_supply_movements WHERE printer_id = ?) AS total`,
    )
    .get(id, id) as { total: number };
  if (links.total > 0) redirect(`${PRINTERS_PATH}?erro=em_uso`);

  const printer = db
    .prepare("SELECT name, branch_id FROM equipment WHERE id = ? AND category = 'impressora'")
    .get(id) as { name: string; branch_id: number | null } | undefined;
  if (!canAccessBranch(admin, printer?.branch_id)) redirect(`${PRINTERS_PATH}?erro=permissao`);
  db.prepare("DELETE FROM equipment WHERE id = ? AND category = 'impressora'").run(id);

  logActivity({
    kind: "equipamento",
    action: "Exclusão",
    summary: `Impressora excluída: ${printer?.name ?? `#${id}`}`,
    actorId: admin.id,
    actorName: admin.name,
    equipmentId: id,
    equipmentName: printer?.name ?? "",
  });

  revalidatePrinting();
  redirect(`${PRINTERS_PATH}?ok=excluido`);
}

export async function createSupplyAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const db = getDb();
  const area = supplyAreaFrom(formData.get("area"));
  const config = areaConfig(area);
  const name = String(formData.get("name") ?? "").trim();
  const category = parseSupplyCategory(area, formData.get("category"));
  const unit = parseSupplyUnit(area, formData.get("unit"));
  const minStock = Number(formData.get("min_stock") ?? 0);
  if (name.length < 2 || !category || !unit || !Number.isInteger(minStock) || minStock < 0) {
    redirect(`${config.listPath}?erro=dados&modal=novo`);
  }

  const exists = db
    .prepare("SELECT id FROM print_supplies WHERE lower(name) = lower(?) AND area = ?")
    .get(name, area) as { id: number } | undefined;
  if (exists) redirect(`${config.listPath}?erro=duplicado&modal=novo`);

  validateCustomFields("insumo", formData, config.listPath);
  const photoPath = (await savePhoto(formData.get("photo"))) ?? "";
  const branchId = scopedBranchId(admin, formData.get("branch_id"), config.listPath);
  const created = db
    .prepare(
      `INSERT INTO print_supplies (name, model, area, category, unit, min_stock, branch_id, notes, photo_path, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      name,
      String(formData.get("model") ?? "").trim(),
      area,
      category,
      unit,
      minStock,
      branchId,
      String(formData.get("notes") ?? "").trim(),
      photoPath,
      new Date().toISOString(),
    );

  saveCustomFieldValues(
    db,
    "insumo",
    "supply_field_values",
    "supply_id",
    Number(created.lastInsertRowid),
    formData,
  );

  logActivity({
    kind: "insumo",
    action: "Cadastro",
    summary: `Insumo cadastrado: ${name}`,
    detail: `Área: ${config.label}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateSupplyArea(area);
  redirect(`${config.listPath}?ok=insumo`);
}

export async function updateSupplyAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const db = getDb();
  const id = Number(formData.get("supply_id") ?? 0);
  const current = id
    ? (db.prepare("SELECT area, photo_path, branch_id FROM print_supplies WHERE id = ?").get(id) as
        | { area: SupplyArea; photo_path: string; branch_id: number | null }
        | undefined)
    : undefined;
  const area = current?.area ?? supplyAreaFrom(formData.get("area"));
  const config = areaConfig(area);
  const name = String(formData.get("name") ?? "").trim();
  const category = parseSupplyCategory(area, formData.get("category"));
  const unit = parseSupplyUnit(area, formData.get("unit"));
  const minStock = Number(formData.get("min_stock") ?? 0);
  if (!id || name.length < 2 || !category || !unit || !Number.isInteger(minStock) || minStock < 0) {
    redirect(`${config.listPath}${id ? `?editar=${id}&erro=dados` : "?erro=dados&modal=novo"}`);
  }

  const exists = db
    .prepare("SELECT id FROM print_supplies WHERE lower(name) = lower(?) AND area = ? AND id <> ?")
    .get(name, area, id) as { id: number } | undefined;
  if (exists) redirect(`${config.listPath}?editar=${id}&erro=duplicado`);

  validateCustomFields("insumo", formData, config.listPath);
  const branchId = scopedBranchId(admin, formData.get("branch_id"), config.listPath);
  if (!canAccessBranch(admin, current?.branch_id)) {
    redirect(`${config.listPath}?erro=permissao`);
  }
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  const photoPath = uploadedPhoto ?? (removePhoto ? "" : (current?.photo_path ?? ""));
  if ((uploadedPhoto || removePhoto) && current?.photo_path) removeUpload(current.photo_path);
  db.prepare(
    `UPDATE print_supplies
        SET name = ?, model = ?, category = ?, unit = ?, min_stock = ?, branch_id = ?, notes = ?, photo_path = ?
      WHERE id = ?`,
  ).run(
    name,
    String(formData.get("model") ?? "").trim(),
    category,
    unit,
    minStock,
    branchId,
    String(formData.get("notes") ?? "").trim(),
    photoPath,
    id,
  );

  saveCustomFieldValues(db, "insumo", "supply_field_values", "supply_id", id, formData);

  logActivity({
    kind: "insumo",
    action: "Edição",
    summary: `Insumo atualizado: ${name}`,
    detail: `Área: ${config.label}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateSupplyArea(area);
  redirect(`${config.listPath}?ok=insumo`);
}

export async function deleteSupplyAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const db = getDb();
  const id = Number(formData.get("supply_id") ?? 0);
  if (!id) redirect(PRINTING_PATH);

  const supply = db.prepare("SELECT name, area, branch_id FROM print_supplies WHERE id = ?").get(id) as
    | { name: string; area: SupplyArea; branch_id: number | null }
    | undefined;
  const config = areaConfig(supply?.area ?? "impressao");

  const used = db
    .prepare("SELECT COUNT(*) AS total FROM print_supply_movements WHERE supply_id = ?")
    .get(id) as { total: number };
  if (used.total > 0) redirect(`${config.listPath}?erro=movimentacoes`);
  if (!canAccessBranch(admin, supply?.branch_id)) {
    redirect(`${config.listPath}?erro=permissao`);
  }
  db.prepare("DELETE FROM print_supplies WHERE id = ?").run(id);

  logActivity({
    kind: "insumo",
    action: "Exclusão",
    summary: `Insumo excluído: ${supply?.name ?? `#${id}`}`,
    detail: `Área: ${config.label}`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateSupplyArea(config.area);
  redirect(`${config.listPath}?ok=excluido`);
}

export async function createSupplyMovementAction(formData: FormData): Promise<void> {
  const user = await requireStaff();
  const db = getDb();
  const supplyId = Number(formData.get("supply_id") ?? 0);
  const kind = MOVEMENT_KINDS.find((option) => option.value === formData.get("kind"))?.value;
  const quantity = Number(formData.get("quantity") ?? 0);
  const back = supplyReturnPath(supplyAreaFrom(formData.get("area")), formData);
  if (!supplyId || !kind || !Number.isInteger(quantity) || quantity <= 0) {
    redirect(`${back}?erro=dados`);
  }

  const supply = db
    .prepare("SELECT id, name, area, category, branch_id FROM print_supplies WHERE id = ?")
    .get(supplyId) as
    | { id: number; name: string; area: SupplyArea; category: SupplyCategory; branch_id: number | null }
    | undefined;
  if (!supply) redirect(`${back}?erro=dados`);
  if (!canAccessBranch(user, supply.branch_id)) redirect(`${back}?erro=permissao`);

  const config = areaConfig(supply.area);
  const backPath = supplyReturnPath(supply.area, formData);
  // Insumo de informática não se vincula a impressora.
  const printerId =
    supply.area === "impressao" ? Number(formData.get("printer_id") ?? 0) || null : null;

  let printerName = "";
  if (printerId) {
    const printer = db
      .prepare("SELECT id, name, branch_id FROM equipment WHERE id = ? AND category = 'impressora'")
      .get(printerId) as { id: number; name: string; branch_id: number | null } | undefined;
    if (!printer) redirect(`${back}?erro=dados`);
    if (!canAccessBranch(user, printer.branch_id)) redirect(`${back}?erro=permissao`);
    printerName = printer.name;
  }

  if (kind === "saida" && quantity > supplyStock(supplyId)) {
    redirect(`${back}?erro=estoque`);
  }

  // Papel A4: setor e usuário que solicitaram a resma, além da data efetiva.
  const isPaper = supply.category === "papel";
  // Insumo de informática: o item é direcionado a um setor, um usuário e um equipamento.
  const isIT = supply.area === "informatica";
  const now = new Date().toISOString();
  const sectorId =
    isPaper || isIT ? Number(formData.get("sector_id") ?? 0) || null : null;
  const requesterId =
    isPaper || isIT ? Number(formData.get("requester_id") ?? 0) || null : null;
  const equipmentId = isIT ? Number(formData.get("equipment_id") ?? 0) || null : null;
  const movedAtInput = isPaper ? String(formData.get("moved_at") ?? "").trim() : "";
  if (movedAtInput && !/^\d{4}-\d{2}-\d{2}$/.test(movedAtInput)) {
    redirect(`${back}?erro=dados`);
  }
  const movedAt = movedAtInput || todayDateValue();

  let sectorName = "";
  if (sectorId) {
    const sector = db.prepare("SELECT name FROM sectors WHERE id = ?").get(sectorId) as
      | { name: string }
      | undefined;
    if (!sector) redirect(`${back}?erro=dados`);
    sectorName = sector.name;
  }
  let requesterName = "";
  if (requesterId) {
    const requester = db.prepare("SELECT name FROM users WHERE id = ?").get(requesterId) as
      | { name: string }
      | undefined;
    if (!requester) redirect(`${back}?erro=dados`);
    requesterName = requester.name;
  }

  // Equipamento de destino (insumos de informática).
  let equipmentName = "";
  if (equipmentId) {
    const target = db
      .prepare("SELECT name, branch_id FROM equipment WHERE id = ?")
      .get(equipmentId) as { name: string; branch_id: number | null } | undefined;
    if (!target) redirect(`${back}?erro=dados`);
    if (!canAccessBranch(user, target.branch_id)) redirect(`${back}?erro=permissao`);
    equipmentName = target.name;
  }

  db.prepare(
    `INSERT INTO print_supply_movements
       (supply_id, printer_id, equipment_id, kind, quantity, actor_id, notes, sector_id,
        requester_id, moved_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    supplyId,
    printerId,
    equipmentId,
    kind,
    quantity,
    user.id,
    String(formData.get("notes") ?? "").trim(),
    sectorId,
    requesterId,
    movedAt,
    now,
  );

  logActivity({
    kind: "estoque",
    action: kind === "entrada" ? "Entrada de estoque" : "Saída de estoque",
    summary: `${kind === "entrada" ? "Entrada" : "Saída"} de ${quantity} ${supply.name}`,
    detail: [
      printerName ? `Impressora: ${printerName}` : null,
      equipmentName ? `Equipamento: ${equipmentName}` : null,
      requesterName
        ? `Solicitado por: ${requesterName}${sectorName ? ` · ${sectorName}` : ""}`
        : sectorName
          ? `Setor: ${sectorName}`
          : null,
      isPaper ? `Data da movimentação: ${formatDateOnly(movedAt)}` : null,
      `Área: ${config.label}`,
    ]
      .filter(Boolean)
      .join(" · "),
    actorId: user.id,
    actorName: user.name,
    equipmentId: printerId ?? equipmentId,
    equipmentName: printerName || equipmentName,
  });

  revalidateSupplyArea(supply.area);
  redirect(`${backPath}?ok=movimentacao`);
}

/**
 * Desfaz uma movimentação sem apagar o histórico: cria o lançamento inverso
 * (entrada vira saída e vice-versa) e marca o original como desfeito.
 */

export async function undoSupplyMovementAction(formData: FormData): Promise<void> {
  const admin = await requireStaff();
  const id = Number(formData.get("movement_id") ?? 0);
  if (!id) redirect(supplyReturnPath(supplyAreaFrom(formData.get("area")), formData));

  const db = getDb();
  const movement = db
    .prepare(
      `SELECT m.id, m.supply_id, m.printer_id, m.equipment_id, m.kind, m.quantity, m.notes,
              m.reversed_at, m.reversal_of_id, m.sector_id, m.requester_id,
              s.name AS supply_name, s.branch_id, s.area
         FROM print_supply_movements m JOIN print_supplies s ON s.id = m.supply_id
        WHERE m.id = ?`,
    )
    .get(id) as
    | {
        id: number;
        supply_id: number;
        printer_id: number | null;
        equipment_id: number | null;
        kind: string;
        quantity: number;
        notes: string;
        reversed_at: string | null;
        reversal_of_id: number | null;
        sector_id: number | null;
        requester_id: number | null;
        supply_name: string;
        branch_id: number | null;
        area: SupplyArea;
      }
    | undefined;
  const back = supplyReturnPath(
    movement?.area ?? supplyAreaFrom(formData.get("area")),
    formData,
  );
  if (!movement) redirect(`${back}?erro=dados`);
  if (!canAccessBranch(admin, movement.branch_id)) redirect(`${back}?erro=permissao`);
  if (movement.reversal_of_id || movement.reversed_at) {
    redirect(`${back}?erro=desfeita`);
  }

  const inverseKind = movement.kind === "entrada" ? "saida" : "entrada";
  if (inverseKind === "saida" && movement.quantity > supplyStock(movement.supply_id)) {
    redirect(`${back}?erro=estoque_desfazer`);
  }

  const now = new Date().toISOString();
  let inverseId = 0;
  db.exec("BEGIN");
  try {
    const result = db
      .prepare(
        `INSERT INTO print_supply_movements
           (supply_id, printer_id, equipment_id, kind, quantity, actor_id, notes, sector_id,
            requester_id, reversal_of_id, moved_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        movement.supply_id,
        movement.printer_id,
        movement.equipment_id,
        inverseKind,
        movement.quantity,
        admin.id,
        `Desfazer da movimentação #${movement.id}${movement.notes ? ` · ${movement.notes}` : ""}`,
        movement.sector_id,
        movement.requester_id,
        movement.id,
        todayDateValue(),
        now,
      );
    inverseId = Number(result.lastInsertRowid);
    db.prepare(
      "UPDATE print_supply_movements SET reversed_at = ?, reversed_by_id = ? WHERE id = ?",
    ).run(now, inverseId, movement.id);

    logActivity({
      kind: "estoque",
      action: "Desfazer movimentação",
      summary: `Movimentação #${movement.id} desfeita: ${movement.quantity} ${movement.supply_name}`,
      detail: `Lançamento compensatório #${inverseId}: ${
        inverseKind === "entrada" ? "entrada" : "saída"
      } de ${movement.quantity}.`,
      actorId: admin.id,
      actorName: admin.name,
    });
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
    redirect(`${back}?erro=desfazer`);
  }

  revalidateSupplyArea(movement.area);
  redirect(`${back}?ok=desfeito`);
}

/**
 * Liga ou desliga a análise de chamados por IA. Só o administrador altera a
 * preferência; a chave do provedor vem da tela de Configurações ou do ambiente.
 */
