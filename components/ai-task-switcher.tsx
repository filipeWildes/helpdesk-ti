"use client";

import { useState, type ReactNode } from "react";
import { inputClass } from "./ui";

/**
 * Seletor de serviço do quadro **Análise por I.A.**: o dropdown escolhe entre
 * Chamados, E-mails, WhatsApp e Chats do Teams, e a tela mostra só as opções do
 * serviço escolhido. Os outros blocos continuam no formulário (ocultos), para o
 * botão Salvar gravar os quatro de uma vez.
 */
export function AiTaskSwitcher({
  options,
  panels,
}: {
  options: Array<{ value: string; label: string }>;
  panels: Record<string, ReactNode>;
}) {
  const [selected, setSelected] = useState(options[0]?.value ?? "");

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="ai-task-service" className="text-xs font-semibold text-slate-800">
          Serviço
        </label>
        <select
          id="ai-task-service"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
          className={`${inputClass} w-auto min-w-40 px-2 py-1 text-xs`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-slate-500">
          Escolha o serviço para ver e salvar as I.As dele.
        </span>
      </div>

      <div className="mt-2 space-y-2">
        {options.map((option) => (
          <div key={option.value} className={option.value === selected ? "" : "hidden"}>
            {panels[option.value]}
          </div>
        ))}
      </div>
    </>
  );
}
