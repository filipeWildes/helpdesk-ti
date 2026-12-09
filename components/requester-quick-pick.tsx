"use client";

import { UserPicker } from "./user-picker";

/**
 * Busca de solicitante usada na confirmação do chamado. A escolha fica no
 * seletor e vai junto do botão “Enviar chamado” (o campo oculto pertence ao
 * formulário da confirmação), então escolher a pessoa não fecha mais o modal.
 */
export function RequesterQuickPick({
  options,
  defaultValue,
  formId,
}: {
  options: Array<{
    id: number;
    name: string;
    login?: string | null;
    detail?: string | null;
  }>;
  defaultValue: number;
  /** Formulário que recebe o `requester_id` no envio do chamado. */
  formId: string;
}) {
  return (
    <UserPicker
      name="requester_id"
      label="Solicitante"
      hint="Digite o nome ou o login e escolha a pessoa; o chamado é aberto para ela ao enviar."
      options={options}
      defaultValue={defaultValue}
      formId={formId}
    />
  );
}
