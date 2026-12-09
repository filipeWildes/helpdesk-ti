"use client";

import { useState, type ReactNode } from "react";
import { ModalForm } from "./modal-form";
import { inputClass, labelClass } from "./ui";

/**
 * “Nova chave” com o modelo escolhido na caixa de seleção: **API Gemini** (nome e
 * chave) ou **API Microsoft** (conta Microsoft, prompt das análises das entradas
 * e credenciais do Microsoft Graph). Ao trocar o modelo, o formulário muda para o
 * correspondente. Os dois formulários são renderizados no servidor e chegam
 * prontos; aqui só se escolhe qual aparece.
 */
export function NewApiConfigModal({
  geminiForm,
  microsoftFields,
  microsoftSubmit,
}: {
  geminiForm: ReactNode;
  microsoftFields: ReactNode;
  /** Botão de cadastrar a chave quando o modelo escolhido é a API Microsoft. */
  microsoftSubmit?: ReactNode;
}) {
  const [model, setModel] = useState<"gemini" | "microsoft">("gemini");

  return (
    <ModalForm
      label="Nova chave"
      title="Nova configuração de API"
      description="Escolha o modelo e preencha os dados que ele pede."
      size="lg"
    >
      <div className="space-y-4">
        <div>
          <label className={labelClass} htmlFor="new-config-model">
            Modelo
          </label>
          <select
            id="new-config-model"
            value={model}
            onChange={(event) =>
              setModel(event.target.value === "microsoft" ? "microsoft" : "gemini")
            }
            className={inputClass}
          >
            <option value="gemini">API Gemini</option>
            <option value="microsoft">API Microsoft</option>
          </select>
          <p className="mt-1 text-xs text-slate-500">
            {model === "gemini"
              ? "A chave do Google AI Studio fica guardada no banco local do servidor e alimenta a análise por IA."
              : "A conta Microsoft, o prompt das análises das entradas e as credenciais do Microsoft Graph ficam na lista de configurações de API."}
          </p>
        </div>

        {model === "gemini" ? (
          geminiForm
        ) : (
          <div className="space-y-4">
            {microsoftFields}
            {microsoftSubmit}
          </div>
        )}
      </div>
    </ModalForm>
  );
}
