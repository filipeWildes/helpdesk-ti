"use server";

/**
 * Ações de sessão: entrar e sair.
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { redirect } from "next/navigation";
import { createSession, destroySession, getCurrentUser } from "../auth";
import { getDb, verifyPassword } from "../db";
import { logActivity } from "../activity";
import { type UserRow } from "../types";
import { normalizeLogin } from "../services/identity";

interface LoginState {
  error?: string;
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const login = normalizeLogin(String(formData.get("login") ?? ""));
  const password = String(formData.get("password") ?? "");

  // Sem banco o erro aparecia como “This page couldn't load”. Agora o motivo vai
  // para o formulário, para dar para corrigir a configuração do site.
  let user: (UserRow & { password_hash: string }) | undefined;
  try {
    user = getDb()
      .prepare("SELECT * FROM users WHERE lower(login) = ? AND active = 1")
      .get(login) as (UserRow & { password_hash: string }) | undefined;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { error: `Banco de dados indisponível: ${detail.slice(0, 180)}` };
  }

  if (!user || !verifyPassword(password, user.password_hash)) {
    return { error: "Usuário ou senha inválidos." };
  }

  await createSession(user.id);
  logActivity({
    kind: "sessao",
    action: "Login",
    summary: `${user.name} entrou no sistema`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) {
    logActivity({
      kind: "sessao",
      action: "Logout",
      summary: `${user.name} saiu do sistema`,
      actorId: user.id,
      actorName: user.name,
      userId: user.id,
      userName: user.name,
    });
  }
  await destroySession();
  redirect("/login");
}
