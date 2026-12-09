import os from "node:os";
import { headers } from "next/headers";

const MAX_LENGTH = 120;

/**
 * Identifica a máquina de onde o chamado foi aberto.
 *
 * O navegador não envia o nome do computador, então a ordem é:
 * 1. `x-client-hostname` / `x-computer-name`, quando um proxy ou agente interno informa;
 * 2. o IP do cliente (`x-forwarded-for` / `x-real-ip`), quando disponível;
 * 3. o hostname do próprio servidor, no acesso local ou sem IP (é ele quem atende).
 */
export async function requestHost(): Promise<string> {
  try {
    const list = await headers();
    const named = (list.get("x-client-hostname") ?? list.get("x-computer-name") ?? "").trim();
    if (named) return named.slice(0, MAX_LENGTH);

    const forwarded = (list.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
    const ip = forwarded || (list.get("x-real-ip") ?? "").trim();
    if (ip && ip !== "127.0.0.1" && ip !== "::1") return ip.slice(0, MAX_LENGTH);
  } catch {
    // Fora de uma requisição (scripts, testes): cai no hostname do servidor.
  }

  return (os.hostname() || "desconhecido").slice(0, MAX_LENGTH);
}
