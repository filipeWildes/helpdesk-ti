"use client";

import { useRef, useState } from "react";
import { inputClass, labelClass } from "./ui";
import { Icon } from "./icons";

/**
 * Senha a partir do primeiro nome, sempre em minúsculas e sem acentos: "Filipe Wildes" →
 * "filipe123"; "JOSÉ DA SILVA" → "jose123".
 */
function passwordFromName(value: string): string {
  const first = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .split(/\s+/)[0] ?? "";
  return `${first.replace(/[^a-zA-Z0-9]/g, "").toLowerCase()}123`;
}

/**
 * Senha inicial do cadastro de usuário. O link abaixo do campo monta a senha a partir do
 * primeiro nome digitado no formulário, no formato `primeironome123`.
 */
export function PasswordField({
  nameInputId,
  id = "password",
  label = "Senha inicial",
}: {
  /** Id do campo de nome do formulário, de onde a senha é montada. */
  nameInputId: string;
  id?: string;
  label?: string;
}) {
  const passwordRef = useRef<HTMLInputElement>(null);
  const [generated, setGenerated] = useState("");

  function generate() {
    const nameInput = document.getElementById(nameInputId) as HTMLInputElement | null;
    const value = passwordFromName(nameInput?.value ?? "");
    if (value === "123") {
      nameInput?.focus();
      return;
    }
    if (passwordRef.current) passwordRef.current.value = value;
    setGenerated(value);
  }

  return (
    <div>
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <input
        ref={passwordRef}
        id={id}
        name="password"
        type="password"
        minLength={6}
        required
        className={inputClass}
        onChange={() => setGenerated("")}
      />
      <button
        type="button"
        onClick={generate}
        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
      >
        <Icon name="novo" className="h-3.5 w-3.5" />
        Gerar senha automaticamente
      </button>
      {generated ? (
        <p className="mt-1 text-xs text-slate-500">
          Senha gerada: <span className="font-mono text-slate-700">{generated}</span>
        </p>
      ) : null}
    </div>
  );
}
