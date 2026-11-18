"use client";

import { useState, useTransition } from "react";
import { reorderDashboardAction, toggleDashboardWidgetAction } from "@/lib/actions";
import type { DashboardScope } from "@/lib/dashboard";
import { Icon } from "./icons";
import { buttonSecondary, buttonSuccess } from "./ui";

export interface DashboardEditorItem {
  key: string;
  visible: boolean;
  title: string;
  hint: string;
}

/**
 * Editor do painel: arrastar para reordenar (ou usar as setas) e mostrar/ocultar.
 * A ordem é aplicada no lugar, sem recarregar a página a partir do topo.
 */
export function DashboardEditor({
  items,
  scope = "principal",
}: {
  items: DashboardEditorItem[];
  scope?: DashboardScope;
}) {
  const [layout, setLayout] = useState(items);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function persist(next: DashboardEditorItem[]) {
    setLayout(next);
    startTransition(async () => {
      await reorderDashboardAction(scope, next.map((item) => item.key));
    });
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= layout.length) return;
    const next = [...layout];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    persist(next);
  }

  function drop(targetKey: string) {
    const from = dragging ? layout.findIndex((item) => item.key === dragging) : -1;
    const to = layout.findIndex((item) => item.key === targetKey);
    setDragging(null);
    setOver(null);
    if (from < 0 || to < 0 || from === to) return;
    const next = [...layout];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    persist(next);
  }

  function toggle(key: string) {
    setLayout((current) =>
      current.map((item) => (item.key === key ? { ...item, visible: !item.visible } : item)),
    );
    startTransition(async () => {
      const data = new FormData();
      data.set("scope", scope);
      data.set("key", key);
      await toggleDashboardWidgetAction(data);
    });
  }

  return (
    <div>
      <p className="text-xs text-slate-500">
        Arraste um quadro pelo ícone de alça ou use as setas para mudar a ordem. Mostre ou oculte o
        que não usa — a escolha fica salva para você.
      </p>

      <ul className="mt-4 divide-y divide-slate-200">
        {layout.map((item, index) => (
          <li
            key={item.key}
            draggable
            onDragStart={(event) => {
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
            }}
            className={`flex flex-wrap items-center gap-2 py-2.5 transition ${
              dragging === item.key ? "opacity-50" : ""
            } ${over === item.key && dragging && dragging !== item.key ? "bg-indigo-50/70" : ""}`}
          >
            <span
              className="grid h-8 w-6 cursor-grab place-items-center rounded text-slate-400 active:cursor-grabbing"
              title="Arraste para reordenar"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                <circle cx="9" cy="6" r="1.4" />
                <circle cx="15" cy="6" r="1.4" />
                <circle cx="9" cy="12" r="1.4" />
                <circle cx="15" cy="12" r="1.4" />
                <circle cx="9" cy="18" r="1.4" />
                <circle cx="15" cy="18" r="1.4" />
              </svg>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-800">{item.title}</p>
              <p className="text-xs text-slate-500">{item.hint}</p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                item.visible ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
              }`}
            >
              {item.visible ? "Visível" : "Oculto"}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Mover para cima"
                disabled={index === 0}
                onClick={() => move(index, -1)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Icon name="chevron" className="h-4 w-4 rotate-180" />
              </button>
              <button
                type="button"
                title="Mover para baixo"
                disabled={index === layout.length - 1}
                onClick={() => move(index, 1)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Icon name="chevron" className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => toggle(item.key)}
              className={`${item.visible ? buttonSecondary : buttonSuccess} px-2.5 py-1 text-xs`}
            >
              {item.visible ? "Ocultar" : "Mostrar"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
