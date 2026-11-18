/**
 * Preferências gerais do sistema, gravadas em `app_settings` (chave/valor).
 *
 * Só o administrador altera esses valores; a leitura é feita pelo servidor em cada
 * abertura de chamado.
 */

import { getDb } from "./db";

/** Chave da preferência que liga ou desliga a análise de chamados por IA. */
export const AI_TRIAGE_SETTING = "ai_triage_enabled";

export function getSetting(key: string): string | null {
  const row = getDb()
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(key, value, new Date().toISOString());
}

/** Preferência do administrador; sem registro, a IA fica ativada quando há chave. */
export function isAiTriageEnabled(): boolean {
  return getSetting(AI_TRIAGE_SETTING) !== "0";
}
