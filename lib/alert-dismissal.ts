import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "./auth";

/**
 * Faixas de alerta que podem ser dispensadas. A lista é fechada para que o
 * cookie só receba nomes conhecidos.
 */
const ALERT_KEYS = new Set(["unread-tickets", "equipment-attention", "low-stock"]);

const COOKIE_PREFIX = "hd_alert_";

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

export async function dismissAlert(key: string): Promise<void> {
  if (!ALERT_KEYS.has(key)) return;
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return;
  store.set(cookieName(key), sessionStamp(token), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}
