"use client";

import { useActionState } from "react";
import { loginAction } from "@/lib/controllers/auth";
import { Icon } from "./icons";
import { buttonPrimary, inputClass, labelClass } from "./ui";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, {});

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className={labelClass} htmlFor="login">
          Usuário
        </label>
        <input
          id="login"
          name="login"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          placeholder="seu.usuario"
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor="password">
          Senha
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
          className={inputClass}
        />
      </div>

      {state.error ? (
        <p className="alert-inline alert-inline-error">
          {state.error}
        </p>
      ) : null}

      <button type="submit" disabled={pending} className={`${buttonPrimary} w-full py-2.5`}>
        {pending ? "Entrando..." : "Entrar"}
        {!pending ? <Icon name="seta" className="h-4 w-4" /> : null}
      </button>
    </form>
  );
}
