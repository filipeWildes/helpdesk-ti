/**
 * Preferências de visibilidade de imagens por usuário e página.
 * Armazenadas em cookies para persistência entre sessões.
 */
import { cookies } from "next/headers";

const COOKIE_PREFIX = "hd_image_pref_";

/** Chave de preferência para uma página específica */
function preferenceKey(page: string, userId: number): string {
  return `${COOKIE_PREFIX}${page}_${userId}`;
}

/**
 * Obtém as preferências de visibilidade de imagens para uma página e usuário.
 * Retorna um objeto mapeando IDs de elementos para mostrar/ocultar.
 */
export async function getImagePreferences(page: string, userId: number): Promise<Record<string, boolean>> {
  const store = await cookies();
  const key = preferenceKey(page, userId);
  const value = store.get(key)?.value;
  
  if (!value) return {};
  
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

/**
 * Define as preferências de visibilidade de imagens para uma página e usuário.
 */
export async function setImagePreferences(page: string, userId: number, preferences: Record<string, boolean>): Promise<void> {
  const store = await cookies();
  const key = preferenceKey(page, userId);
  store.set(key, JSON.stringify(preferences), {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
  });
}