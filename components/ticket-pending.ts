/**
 * Texto exibido enquanto o envio do novo chamado é processado (triagem por IA +
 * criação do rascunho). Evita a sensação de travamento entre o formulário e a
 * revisão do chamado.
 */
export const TICKET_PENDING = {
  title: "Analisando o chamado…",
  description:
    "A triagem está classificando categoria, criticidade, fila e equipamento a partir do seu relato. O resumo para confirmação vai abrir em seguida.",
} as const;
