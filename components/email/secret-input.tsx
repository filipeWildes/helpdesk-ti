"use client";

import { useState } from "react";
import { Icon } from "../icons";
import { inputClass } from "../ui";

/**
 * Campo de segredo com o botão de mostrar/ocultar a chave.
 *
 * O valor nunca vem do servidor: ao editar, o campo começa vazio e só substitui
 * o segredo salvo quando algo novo é digitado.
 */
export function SecretInput({
  id,
  name,
  placeholder,
  hasStoredValue = false,
  defaultValue = "",
}: {
  id: string;
  name: string;
  placeholder: string;
  hasStoredValue?: boolean;
  /** Valor salvo, mostrado no campo (o olho alterna entre mostrar e ocultar). */
  defaultValue?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        defaultValue={defaultValue}
        autoComplete="new-password"
        spellCheck={false}
        placeholder={placeholder}
        data-secret-input={hasStoredValue ? "stored" : "empty"}
        className={`${inputClass} pr-11 font-mono text-xs`}
      />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? "Ocultar segredo" : "Mostrar segredo"}
        title={visible ? "Ocultar segredo" : "Mostrar segredo"}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
      >
        <Icon name={visible ? "olho_fechado" : "olho"} className="h-4 w-4" />
      </button>
    </div>
  );
}
