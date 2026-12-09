/**
 * Canal único de atualização, mantido em memória do processo.
 *
 * O navegador abre uma conexão SSE em `/api/live` e fica esperando; quando uma
 * gravação relevante acontece, `notifyLiveChange` publica um comando para todas
 * as telas conectadas. Assim não existe polling de endpoints.
 *
 * O estado fica no `globalThis` porque o Next.js empacota server actions e rotas
 * separadamente: sem isso cada bundle teria a sua própria lista de ouvintes.
 */
export interface LiveChange {
  version: number;
  source: string;
  at: string;
}

type Listener = (change: LiveChange) => void;

interface LiveState {
  version: number;
  listeners: Set<Listener>;
}

const globalRef = globalThis as typeof globalThis & { __helpdeskLive?: LiveState };

function liveState(): LiveState {
  globalRef.__helpdeskLive ??= { version: 0, listeners: new Set<Listener>() };
  return globalRef.__helpdeskLive;
}

export function liveVersion(): number {
  return liveState().version;
}

/** Registra um ouvinte da conexão aberta; devolve a função que o remove. */
export function subscribeLive(listener: Listener): () => void {
  const state = liveState();
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

/** Envia o único comando de atualização para todas as telas conectadas. */
export function notifyLiveChange(source = "dados"): void {
  const state = liveState();
  state.version += 1;
  const change: LiveChange = {
    version: state.version,
    source,
    at: new Date().toISOString(),
  };

  for (const listener of [...state.listeners]) {
    try {
      listener(change);
    } catch {
      // Conexão encerrada pelo navegador: deixa de ouvir.
      state.listeners.delete(listener);
    }
  }
}
