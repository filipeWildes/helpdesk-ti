"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { reorderDashboardAction, toggleDashboardWidgetAction } from "@/lib/actions";
import type { DashboardScope, DashboardSection } from "@/lib/dashboard";
import { buttonSecondary } from "./ui";

export interface DashboardGridItem {
  key: string;
  title: string;
  hint: string;
  visible: boolean;
  content: ReactNode;
}

/**
 * Modo de personalização do painel: os próprios quadros ficam na tela, esmaecidos
 * quando ocultos. Arraste um quadro para reordenar; clique em Ocultar/Mostrar para
 * alternar a visibilidade sem abrir uma lista separada.
 */
export function DashboardGrid({
  items,
  scope = "principal",
  section = "dashboard",
  variant = "dashboard",
  columns = 3,
}: {
  items: DashboardGridItem[];
  scope?: DashboardScope;
  section?: DashboardSection;
  variant?: "dashboard" | "summary" | "alert";
  columns?: 3 | 4;
}) {
  const isSummary = variant === "summary";
  const isAlert = variant === "alert";
  const [layout, setLayout] = useState(items);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const dragged = useRef(false);

  function persistOrder(next: DashboardGridItem[]) {
    setLayout(next);
    startTransition(async () => {
      await reorderDashboardAction(scope, next.map((item) => item.key), section);
    });
  }

  function drop(targetKey: string) {
    if (!dragging || dragging === targetKey) {
      setDragging(null);
      setOver(null);
      return;
    }
    const next = [...layout];
    const from = next.findIndex((item) => item.key === dragging);
    const to = next.findIndex((item) => item.key === targetKey);
    setDragging(null);
    setOver(null);
    if (from < 0 || to < 0) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    persistOrder(next);
    window.setTimeout(() => {
      dragged.current = false;
    }, 50);
  }

  function toggle(key: string) {
    if (dragged.current) return;
    setLayout((current) =>
      current.map((item) => (item.key === key ? { ...item, visible: !item.visible } : item)),
    );
    startTransition(async () => {
      const data = new FormData();
      data.set("scope", scope);
      data.set("section", section);
      data.set("key", key);
      await toggleDashboardWidgetAction(data);
    });
  }

  return (
    <div>
      <p className="alert-inline alert-inline-info">
        {isAlert
          ? "Arraste as faixas de alerta para reordenar. Clique em uma faixa para ocultá-la ou mostrá-la; as ocultas continuam visíveis, apenas esmaecidas."
          : isSummary
            ? "Arraste os resumos para reordenar. Clique em um resumo para ocultá-lo ou mostrá-lo; os ocultos continuam visíveis, apenas esmaecidos."
            : "Arraste os quadros para reordenar. Clique em um quadro para ocultá-lo ou mostrá-lo; os ocultos continuam visíveis, apenas esmaecidos."}{" "}
        Suas escolhas ficam salvas.
      </p>
      <div
        className={
          isAlert
            ? "space-y-3"
            : `grid gap-4 md:grid-cols-2 ${columns === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`
        }
      >
        {layout.map((item) => (
          <div
            key={item.key}
            draggable
            onDragStart={(event) => {
              dragged.current = true;
              setDragging(item.key);
              event.dataTransfer.effectAllowed = "move";
            }}
            onDragEnter={() => setOver(item.key)}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }}
            onDrop={(event) => {
              event.preventDefault();
              drop(item.key);
            }}
            onDragEnd={() => {
              setDragging(null);
              setOver(null);
              window.setTimeout(() => {
                dragged.current = false;
              }, 50);
            }}
            onClick={() => toggle(item.key)}
            className={`relative cursor-grab transition active:cursor-grabbing ${
              item.visible ? "" : "opacity-40 grayscale"
            } ${dragging === item.key ? "opacity-20" : ""} ${
              over === item.key && dragging && dragging !== item.key ? "ring-2 ring-indigo-400" : ""
            } ${isAlert ? "rounded-xl" : isSummary ? "rounded-xl" : "h-full rounded-xl"}`}
          >
            <div className="pointer-events-none h-full">{item.content}</div>
            {isSummary || isAlert ? (
              <div className="mt-1 flex items-center justify-between px-2 pb-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  {item.visible ? "Arraste" : "Oculto"}
                </span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    toggle(item.key);
                  }}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                >
                  {item.visible ? "Ocultar" : "Mostrar"}
                </button>
              </div>
            ) : (
              <>
                <span className="absolute left-3 top-3 rounded-md bg-slate-900/70 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
                  {item.visible ? "Arraste" : "Oculto"}
                </span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    toggle(item.key);
                  }}
                  className={`${buttonSecondary} absolute right-3 top-3 px-2.5 py-1 text-xs`}
                >
                  {item.visible ? "Ocultar" : "Mostrar"}
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
