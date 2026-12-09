/**
 * Regras de identificação de usuário (serviço de domínio).
 *
 * Usadas pelo login e pelo cadastro/edição de usuários, para que o mesmo
 * critério de login válido valha em todos os pontos do sistema.
 */

/** Login é sempre minúsculo e sem espaços nas pontas. */
export function normalizeLogin(value: string): string {
  return value.trim().toLowerCase();
}

/** Login aceito: 3 a 32 caracteres entre letras, números, ponto, hífen e sublinhado. */
export function isValidLogin(login: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(login);
}

/** Converte um texto livre em identificador curto (usado em campos do formulário). */
export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}
