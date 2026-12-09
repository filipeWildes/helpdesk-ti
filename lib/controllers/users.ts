"use server";

/**
 * Ações de usuários, senha e foto de perfil.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser, requireStaff, requireUser } from "../auth";
import { canAccessBranch } from "../branch-scope";
import { getDb, hashPassword, verifyPassword } from "../db";
import { logActivity } from "../activity";
import { removeUpload, savePhoto } from "../uploads";
import { type Role, type UserRow } from "../types";
import { isValidLogin, normalizeLogin } from "../services/identity";
import { seedUserLayout } from "../ui-defaults";

/**
 * Técnico gerencia apenas usuários de uma das filiais pelas quais responde e nunca
 * contas de administrador; para o administrador não há restrição.
 */
function ensureManagedUser(
  actor: UserRow,
  target: { branchIds: number[]; role: Role },
): void {
  if (actor.role !== "agente") return;
  if (target.role === "admin" || !target.branchIds.some((id) => canAccessBranch(actor, id))) {
    redirect("/usuarios?erro=permissao");
  }
}

/** Filiais do formulário obrigatórias e dentro do escopo do técnico. */
function ensureManagedBranches(actor: UserRow, branchIds: number[]): void {
  if (actor.role !== "agente") return;
  if (!branchIds.length || branchIds.some((id) => !canAccessBranch(actor, id))) {
    redirect("/usuarios?erro=permissao");
  }
}

/** Filiais enviadas pelo formulário: no máximo duas, a primeira é a principal. */
function formBranchIds(formData: FormData): number[] {
  const ids: number[] = [];
  for (const value of formData.getAll("branch_id")) {
    const id = Number(value ?? 0) || 0;
    if (id && !ids.includes(id) && ids.length < 2) ids.push(id);
  }
  return ids;
}

/** Regrava os vínculos do usuário com as filiais escolhidas. */
function saveUserBranches(
  db: ReturnType<typeof getDb>,
  userId: number,
  branchIds: number[],
): void {
  db.prepare("DELETE FROM user_branches WHERE user_id = ?").run(userId);
  const insert = db.prepare(
    "INSERT OR IGNORE INTO user_branches (user_id, branch_id) VALUES (?, ?)",
  );
  for (const branchId of branchIds) insert.run(userId, branchId);
}

/** Filiais já vinculadas ao usuário (com a filial principal como reserva legada). */
function userBranchIds(
  db: ReturnType<typeof getDb>,
  userId: number,
  primary: number | null,
): number[] {
  const rows = db
    .prepare("SELECT branch_id FROM user_branches WHERE user_id = ? ORDER BY branch_id")
    .all(userId) as Array<{ branch_id: number }>;
  if (rows.length) return rows.map((row) => row.branch_id);
  return primary ? [primary] : [];
}

/** Setor escolhido precisa pertencer a pelo menos uma filial do técnico. */
function ensureManagedSector(db: ReturnType<typeof getDb>, actor: UserRow, sectorId: number | null): void {
  if (actor.role !== "agente" || !sectorId) return;
  const sector = db.prepare("SELECT branch_id FROM sectors WHERE id = ?").get(sectorId) as
    | { branch_id: number | null }
    | undefined;
  if (!sector) redirect("/usuarios?erro=permissao");
  const links = db
    .prepare("SELECT branch_id FROM sector_branches WHERE sector_id = ?")
    .all(sectorId) as Array<{ branch_id: number }>;
  const branchIds = links.length
    ? links.map((link) => link.branch_id)
    : sector.branch_id
      ? [sector.branch_id]
      : [];
  if (!branchIds.some((branchId) => canAccessBranch(actor, branchId))) {
    redirect("/usuarios?erro=permissao");
  }
}

export async function createUserAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  const login = normalizeLogin(String(formData.get("login") ?? ""));
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const sectorId = Number(formData.get("sector_id") ?? 0) || null;
  const branchIds = formBranchIds(formData);
  const branchId = branchIds[0] ?? null;
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "solicitante") as Role;
  const photoPath = (await savePhoto(formData.get("photo"))) ?? "";
  // Administradores não atuam em fila de atendimento.
  const teamId = role === "admin" ? null : Number(formData.get("team_id") ?? 0) || null;

  if (name.length < 2 || !isValidLogin(login) || !email.includes("@") || password.length < 6) {
    redirect("/usuarios?erro=dados");
  }

  const exists = db
    .prepare("SELECT id FROM users WHERE lower(login) = ? OR lower(email) = ?")
    .get(login, email) as { id: number } | undefined;
  if (exists) redirect("/usuarios?erro=duplicado");

  // Técnico só cria contas das próprias filiais e não cria administradores.
  if (actor.role === "agente" && role === "admin") redirect("/usuarios?erro=permissao");
  ensureManagedBranches(actor, branchIds);
  ensureManagedSector(db, actor, sectorId);

  const created = db
    .prepare(
      "INSERT INTO users (name, login, email, sector_id, branch_id, password_hash, role, team_id, photo_path, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
    )
    .run(
      name,
      login,
      email,
      sectorId,
      branchId,
      hashPassword(password),
      role,
      teamId,
      photoPath,
      new Date().toISOString(),
    );
  saveUserBranches(db, Number(created.lastInsertRowid), branchIds);
  // Conta nova começa com o mesmo padrão de colunas, painéis e dashboard dos demais.
  seedUserLayout(db, Number(created.lastInsertRowid));

  logActivity({
    kind: "usuario",
    action: "Cadastro",
    summary: `Usuário criado: ${name}`,
    detail: `Login ${login} · ${role === "admin" ? "Administrador" : role === "agente" ? "Técnico" : "Solicitante"}`,
    actorId: actor.id,
    actorName: actor.name,
    userId: Number(created.lastInsertRowid),
    userName: name,
  });

  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function updateUserAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const db = getDb();
  const userId = Number(formData.get("user_id") ?? 0);
  let name = String(formData.get("name") ?? "").trim();
  let login = normalizeLogin(String(formData.get("login") ?? ""));
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const sectorId = Number(formData.get("sector_id") ?? 0) || null;
  const branchIds = formBranchIds(formData);
  const branchId = branchIds[0] ?? null;
  let role = String(formData.get("role") ?? "solicitante") as Role;
  const requestedTeam = Number(formData.get("team_id") ?? 0) || null;

  if (!userId) redirect("/usuarios?erro=dados");

  const target = db
    .prepare(
      "SELECT id, name, login, role, is_primary, photo_path, branch_id FROM users WHERE id = ?",
    )
    .get(userId) as
    | {
        id: number;
        name: string;
        login: string;
        role: Role;
        is_primary: number;
        photo_path: string;
        branch_id: number | null;
      }
    | undefined;
  if (!target) redirect("/usuarios?erro=dados");
  ensureManagedUser(actor, {
    role: target.role,
    branchIds: userBranchIds(db, target.id, target.branch_id),
  });
  if (actor.role === "agente" && role === "admin") redirect("/usuarios?erro=permissao");
  ensureManagedBranches(actor, branchIds);
  ensureManagedSector(db, actor, sectorId);

  // A conta primária acompanha o sistema: nome, login e papel são fixos.
  if (target.is_primary === 1) {
    name = target.name;
    login = target.login;
    role = "admin";
  }

  if (name.length < 2 || !isValidLogin(login) || !email.includes("@")) {
    redirect("/usuarios?erro=dados");
  }
  if (userId === actor.id && actor.role === "admin" && role !== "admin") {
    redirect("/usuarios?erro=proprio");
  }

  // Administradores não atuam em fila de atendimento.
  const teamId = role === "admin" ? null : requestedTeam;
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  const photoPath = uploadedPhoto ?? (removePhoto ? "" : target.photo_path);
  if ((uploadedPhoto || removePhoto) && target.photo_path) removeUpload(target.photo_path);

  const exists = db
    .prepare("SELECT id FROM users WHERE (lower(login) = ? OR lower(email) = ?) AND id != ?")
    .get(login, email, userId) as { id: number } | undefined;
  if (exists) redirect("/usuarios?erro=duplicado");

  db.prepare(
    "UPDATE users SET name = ?, login = ?, email = ?, sector_id = ?, branch_id = ?, role = ?, team_id = ?, photo_path = ? WHERE id = ?",
  ).run(name, login, email, sectorId, branchId, role, teamId, photoPath, userId);
  saveUserBranches(db, userId, branchIds);

  logActivity({
    kind: "usuario",
    action: "Edição",
    summary: `Usuário atualizado: ${name}`,
    detail: `Login ${login}`,
    actorId: actor.id,
    actorName: actor.name,
    userId,
    userName: name,
  });

  revalidatePath("/usuarios");
  revalidatePath("/", "layout");
  redirect("/usuarios");
}

export async function deleteUserAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const db = getDb();
  const userId = Number(formData.get("user_id") ?? 0);
  if (!userId) redirect("/usuarios?erro=dados");
  if (userId === actor.id) redirect("/usuarios?erro=proprio");

  const user = db.prepare("SELECT id, name, role, branch_id FROM users WHERE id = ?").get(userId) as
    | { id: number; name: string; role: Role; branch_id: number | null }
    | undefined;
  if (!user) redirect("/usuarios?erro=dados");
  ensureManagedUser(actor, {
    role: user.role,
    branchIds: userBranchIds(db, user.id, user.branch_id),
  });

  if (user.role === "admin") {
    const admins = db
      .prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND active = 1")
      .get() as { total: number };
    if (admins.total <= 1) redirect("/usuarios?erro=ultimo_admin");
  }

  const history = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM tickets WHERE requester_id = ? OR assignee_id = ?)
            + (SELECT COUNT(*) FROM ticket_messages WHERE author_id = ?)
            + (SELECT COUNT(*) FROM ticket_events WHERE actor_id = ?)
            + (SELECT COUNT(*) FROM print_supply_movements WHERE actor_id = ?)
            + (SELECT COUNT(*) FROM equipment WHERE user_id = ?) AS total`,
    )
    .get(userId, userId, userId, userId, userId, userId) as { total: number };
  if (history.total > 0) redirect("/usuarios?erro=com_historico");

  db.prepare("DELETE FROM users WHERE id = ?").run(userId);

  logActivity({
    kind: "usuario",
    action: "Exclusão",
    summary: `Usuário excluído: ${user.name}`,
    actorId: actor.id,
    actorName: actor.name,
    userId,
    userName: user.name,
  });

  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function toggleUserAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const userId = Number(formData.get("user_id") ?? 0);
  const active = formData.get("active") === "1" ? 0 : 1;
  if (!userId) redirect("/usuarios");
  if (userId === actor.id) redirect("/usuarios?erro=proprio");

  const db = getDb();
  const target = db
    .prepare("SELECT name, role, branch_id FROM users WHERE id = ?")
    .get(userId) as { name: string; role: Role; branch_id: number | null } | undefined;
  if (!target) redirect("/usuarios?erro=dados");
  ensureManagedUser(actor, {
    role: target.role,
    branchIds: userBranchIds(db, userId, target.branch_id),
  });
  db.prepare("UPDATE users SET active = ? WHERE id = ?").run(active, userId);
  if (!active) db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);

  logActivity({
    kind: "usuario",
    action: active ? "Reativação" : "Desativação",
    summary: `Usuário ${active ? "reativado" : "desativado"}: ${target.name}`,
    actorId: actor.id,
    actorName: actor.name,
    userId,
    userName: target.name,
  });

  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function resetPasswordAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const userId = Number(formData.get("user_id") ?? 0);
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("password_confirm") ?? "");
  if (!userId || password.length < 6 || password !== confirmation) {
    redirect("/usuarios?erro=senha");
  }

  const db = getDb();
  const target = db
    .prepare("SELECT name, role, branch_id FROM users WHERE id = ?")
    .get(userId) as { name: string; role: Role; branch_id: number | null } | undefined;
  if (!target) redirect("/usuarios?erro=dados");
  ensureManagedUser(actor, {
    role: target.role,
    branchIds: userBranchIds(db, userId, target.branch_id),
  });
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
    hashPassword(password),
    userId,
  );
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);

  logActivity({
    kind: "usuario",
    action: "Redefinição de senha",
    summary: `Senha redefinida: ${target.name}`,
    actorId: actor.id,
    actorName: actor.name,
    userId,
    userName: target.name,
  });

  revalidatePath("/usuarios");
  redirect("/usuarios");
}

export async function changePasswordAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirmation = String(formData.get("password_confirm") ?? "");

  const row = getDb().prepare("SELECT password_hash FROM users WHERE id = ?").get(user.id) as
    | { password_hash: string }
    | undefined;
  if (
    !row ||
    !verifyPassword(current, row.password_hash) ||
    next.length < 6 ||
    next !== confirmation
  ) {
    redirect("/perfil?erro=senha");
  }

  getDb()
    .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
    .run(hashPassword(next), user.id);
  logActivity({
    kind: "usuario",
    action: "Alteração de senha",
    summary: `${user.name} alterou a própria senha`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });
  redirect("/perfil?ok=1");
}

/** O próprio usuário atualiza ou remove a foto do perfil. */

export async function updateProfilePhotoAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const uploadedPhoto = await savePhoto(formData.get("photo"));
  const removePhoto = formData.get("remove_photo") === "1";
  if (!uploadedPhoto && !removePhoto) redirect("/perfil?erro=foto");

  const current = getDb()
    .prepare("SELECT photo_path FROM users WHERE id = ?")
    .get(user.id) as { photo_path: string } | undefined;
  const photoPath = uploadedPhoto ?? "";
  if (current?.photo_path && (uploadedPhoto || removePhoto)) {
    removeUpload(current.photo_path);
  }

  getDb().prepare("UPDATE users SET photo_path = ? WHERE id = ?").run(photoPath, user.id);

  logActivity({
    kind: "usuario",
    action: "Foto de perfil",
    summary: `${user.name} ${uploadedPhoto ? "atualizou" : "removeu"} a própria foto`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });

  revalidatePath("/perfil");
  revalidatePath("/", "layout");
  redirect("/perfil?ok=foto");
}

/* ------------------------------------------------------------------ *
 * Administração: categorias, itens do formulário e equipamentos
 * ------------------------------------------------------------------ */

/** Gera o código gravado no chamado: sem acentos, minúsculo e com hífens. */
