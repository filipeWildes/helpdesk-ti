import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db";
import type { Role, UserRow } from "./types";

export const SESSION_COOKIE = "hd_session";
const SESSION_DAYS = 7;

export async function createSession(userId: number): Promise<void> {
  const db = getDb();
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
    token,
    userId,
    expiresAt.toISOString(),
  );
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    getDb().prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }
  store.delete(SESSION_COOKIE);
}

export const getCurrentUser = cache(async (): Promise<UserRow | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const row = getDb()
    .prepare(
      `SELECT u.id, u.name, u.login, u.email, u.sector_id, u.role, u.is_primary,
              u.team_id, u.photo_path, u.dashboard_mode, u.active, u.created_at,
              sct.name AS sector_name
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN sectors sct ON sct.id = u.sector_id
        WHERE s.token = ? AND s.expires_at > ? AND u.active = 1`,
    )
    .get(token, new Date().toISOString()) as UserRow | undefined;

  return row ?? null;
});

export async function requireUser(): Promise<UserRow> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export function isStaff(user: Pick<UserRow, "role">): boolean {
  return user.role === "admin" || user.role === "agente";
}

export async function requireStaff(): Promise<UserRow> {
  const user = await requireUser();
  if (!isStaff(user)) redirect("/chamados");
  return user;
}

export async function requireAdmin(): Promise<UserRow> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/chamados");
  return user;
}

export function canSeeTicket(
  user: Pick<UserRow, "id" | "role">,
  ticket: { requester_id: number },
): boolean {
  return user.role === "admin" || user.role === "agente" || ticket.requester_id === user.id;
}

export async function requireRole(roles: Role[]): Promise<UserRow> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/chamados");
  return user;
}
