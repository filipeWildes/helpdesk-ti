"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Campo de segundos de uma opção de I.A. Fica desabilitado quando a opção acima
 * está em “Nenhuma”: sem provedor escolhido não há espera para configurar, e o
 * valor guardado continua indo junto no envio do formulário.
 */
export function AiTimeoutInput({
  name,
  defaultValue,
  min,
  max,
  label,
  disabledInitially = false,
  disableWhenEmpty = false,
}: {
  name: string;
  defaultValue: number;
  min: number;
  max: number;
  label: string;
  /** Já começa desabilitado (opção vazia na tela). */
  disabledInitially?: boolean;
  /** Acompanha o seletor da mesma opção: vazio desabilita o campo. */
  disableWhenEmpty?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [disabled, setDisabled] = useState(disabledInitially);

  useEffect(() => {
    if (!disableWhenEmpty) return;
    const select = inputRef.current?.closest("[data-ai-option]")?.querySelector("select");
    if (!select) return;
    const sync = () => setDisabled(select.value === "");
    sync();
    select.addEventListener("change", sync);
    return () => select.removeEventListener("change", sync);
  }, [disableWhenEmpty]);

  return (
    <>
      {/* Desabilitado, o campo não é enviado: o escondido mantém o valor guardado. */}
      <input
        ref={inputRef}
        type="number"
        name={disabled ? undefined : name}
        min={min}
        max={max}
        step={1}
        required={!disabled}
        defaultValue={defaultValue}
        disabled={disabled}
        aria-label={label}
        className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-xs text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
      />
      {disabled ? <input type="hidden" name={name} value={defaultValue} /> : null}
    </>
  );
}
