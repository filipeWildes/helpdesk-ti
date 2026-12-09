"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "./icons";
import { LIVE_REFRESH_EVENT } from "./live-refresh";
import { ticketCode } from "@/lib/types";

interface AlertItem {
  id: number;
  subject: string;
  priority: string;
  created_at: string;
  requester_name: string;
  category_name: string | null;
  team_name: string | null;
  channel_name?: string | null;
}

const PRIORITY_LABELS: Record<string, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};

// Aviso de chamado novo em azul (indigo); a faixa de nova mensagem é roxa.
const ALERT_STYLE = {
  card: "border-indigo-400 bg-indigo-50 shadow-indigo-950/20",
  label: "text-indigo-700",
  icon: "bg-indigo-600 text-white",
};

/**
 * Atualização automática dos chamados novos. Não usa WebSocket nem serviço
 * externo: uma consulta ao abrir a tela e, depois, só quando o servidor envia o
 * comando único de atualização pela conexão de `/api/live`.
 */
export function TicketAlerts({
  role,
  initialLastId = 0,
}: {
  role: "admin" | "agente" | "solicitante";
  initialLastId?: number;
}) {
  const [items, setItems] = useState<AlertItem[]>([]);
  const lastId = useRef(initialLastId);

  useEffect(() => {
    if (role === "solicitante") return;
    let stopped = false;

    async function poll() {
      if (stopped) return;
      try {
        const response = await fetch(`/api/notifications?after=${lastId.current}`, {
          cache: "no-store",
        });
        if (response.status === 401) {
          stopped = true;
          window.removeEventListener(LIVE_REFRESH_EVENT, poll);
          return;
        }
        if (!response.ok) return;
        const data = (await response.json()) as { lastId?: number; items?: AlertItem[] };
        if (typeof data.lastId === "number") lastId.current = data.lastId;
        if (data.items?.length) {
          setItems((current) => [...data.items!, ...current].slice(0, 5));
        }
      } catch {
        // Rede momentaneamente indisponível: a próxima atualização tenta de novo.
      }
    }

    void poll();
    window.addEventListener(LIVE_REFRESH_EVENT, poll);
    return () => {
      stopped = true;
      window.removeEventListener(LIVE_REFRESH_EVENT, poll);
    };
  }, [role]);

  if (role === "solicitante" || !items.length) return null;

  return (
    <div
      aria-live="polite"
      className="fixed right-4 top-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
    >
      {items.map((item) => {
        const tone = ALERT_STYLE;
        return (
        <div
          key={item.id}
          className={`rounded-xl border border-l-4 p-4 shadow-2xl ${tone.card}`}
        >
          <div className="flex items-start gap-2">
            <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${tone.icon}`}>
              <Icon name="chamados" className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-xs font-bold uppercase tracking-wide ${tone.label}`}>
                Novo chamado · {ticketCode(item.id)}
              </p>
              <Link
                href={`/chamados/${item.id}`}
                onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
                className="mt-1 block truncate text-sm font-semibold text-slate-900 hover:text-indigo-600"
              >
                {item.subject}
              </Link>
              <p className="mt-1 text-xs font-medium text-slate-700">
                {item.requester_name} · {PRIORITY_LABELS[item.priority] ?? item.priority}
                {item.channel_name ? ` · ${item.channel_name}` : ""}
                {item.category_name ? ` · ${item.category_name}` : ""}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {item.team_name ?? "Sem fila"} · abra para assumir ou revisar a triagem.
              </p>
            </div>
            <button
              type="button"
              aria-label="Dispensar aviso"
              onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-indigo-400 hover:bg-indigo-100 hover:text-indigo-700"
            >
              <Icon name="fechar" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        );
      })}
    </div>
  );
}
