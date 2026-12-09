"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Role } from "@/lib/types";
import { LIVE_REFRESH_EVENT } from "./live-refresh";

/** Contadores do menu lateral devolvidos por `/api/sidebar-count`. */
type CountField = "unread" | "progress" | "resolved" | "cancelled" | "drafts" | "deleted";

type CountPayload = Partial<Record<CountField, number>>;

/**
 * Contador do menu lateral. O layout do servidor entrega o valor inicial; o
 * componente confere de novo ao navegar e quando o servidor envia o comando único
 * de atualização — sem consultas periódicas. `field` escolhe o contador: chamados
 * não lidos, em andamento, resolvidos, cancelados, rascunhos ou excluídos.
 */
export function SidebarCountBadge({
  initialCount,
  role,
  field = "unread",
}: {
  initialCount: number;
  role: Role;
  field?: CountField;
}) {
  const [count, setCount] = useState(initialCount);
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";

  useEffect(() => {
    setCount(initialCount);
  }, [initialCount]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch("/api/sidebar-count", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as CountPayload;
        const value = data[field];
        if (active && typeof value === "number") setCount(value);
      } catch {
        // Rede momentaneamente indisponível: mantém o valor atual.
      }
    }

    void load();
    window.addEventListener(LIVE_REFRESH_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(LIVE_REFRESH_EVENT, load);
    };
  }, [pathname, search, role, field]);

  // Os recortes da lista (não lidos, resolvidos, cancelados, rascunhos e excluídos)
  // mostram o número mesmo em zero, para o contador existir sempre; o de chamados em
  // andamento só aparece quando há algo.
  if (field === "progress" && count <= 0) return null;

  return (
    <span
      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
        count > 0 ? "bg-indigo-500 text-white" : "bg-white/10 text-slate-300"
      }`}
    >
      {count}
    </span>
  );
}
