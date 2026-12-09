import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "./auth";

/**
 * Faixas de alerta que podem ser dispensadas. A lista é fechada para que o
 * cookie só receba nomes conhecidos. Os avisos recorrentes carregam a situação
 * no fim da chave (`unread-tickets:3`), então uma dispensa antiga não esconde a
 * ocorrência seguinte; a de resposta carrega o id da última mensagem avisada.
 */
const ALERT_KEY_PATTERNS = [
  /^unread-tickets(?::\d+)?$/,
  /^equipment-attention(?::\d+)?$/,
  /^low-stock(?::\d+)?$/,
  /^ticket-reply-\d+$/,
];

const COOKIE_PREFIX = "hd_alert_";

function isKnownAlertKey(key: string): boolean {
  return ALERT_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

/** Marcador da sessão de login atual: muda a cada novo login. */
function sessionStamp(token: string): string {
  return createHash("sha256").update(token).digest("base64url").slice(0, 16);
}

function cookieName(key: string): string {
  return `${COOKIE_PREFIX}${key}`;
}

/**
 * A dispensa vale apenas para a sessão aberta: o cookie não tem validade
 * própria (morre com o navegador) e o valor guarda o marcador do token de
 * login, então um novo login volta a mostrar todas as faixas.
 */
export async function dismissedAlertKeys(keys: string[]): Promise<Set<string>> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return new Set();
  const stamp = sessionStamp(token);
  const dismissed = new Set<string>();
  for (const key of keys) {
    if (store.get(cookieName(key))?.value === stamp) dismissed.add(key);
  }
  return dismissed;
}

export async function isAlertDismissed(key: string): Promise<boolean> {
  return (await dismissedAlertKeys([key])).has(key);
}

/**
 * Remove as faixas já dispensadas nesta sessão antes de renderizar, para que o
 * alerta não apareça e desapareça no navegador.
 */
export async function withoutDismissedAlerts<T extends { key: string }>(
  alerts: T[],
): Promise<T[]> {
  if (!alerts.length) return alerts;
  const dismissed = await dismissedAlertKeys(alerts.map((alert) => alert.key));
  if (!dismissed.size) return alerts;
  return alerts.filter((alert) => !dismissed.has(alert.key));
}

/**
 * Esquece a dispensa dos avisos que não existem mais: quando o alerta é
 * resolvido (chamados lidos, equipamento consertado, estoque reposto), ele sai do
 * quadro e a próxima ocorrência volta a aparecer, em vez de ficar escondida pelo
 * clique de uma sessão anterior.
 */
export async function clearResolvedDismissals(activeKeys: string[]): Promise<void> {
  const store = await cookies();
  const active = new Set(activeKeys);
  for (const cookie of store.getAll()) {
    if (!cookie.name.startsWith(COOKIE_PREFIX)) continue;
    const key = cookie.name.slice(COOKIE_PREFIX.length);
    if (!active.has(key)) store.delete(cookie.name);
  }
}

export async function dismissAlert(key: string): Promise<void> {
  if (!isKnownAlertKey(key)) return;
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return;
  store.set(cookieName(key), sessionStamp(token), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}
