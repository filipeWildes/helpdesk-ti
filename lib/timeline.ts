/**
 * Texto padronizado dos eventos do chamado. A mesma função alimenta o Andamento
 * (solicitante/técnico) e o Histórico de alterações (administrador), para que o
 * mesmo fato apareça sempre com a mesma redação.
 */
export function formatEventDetail(detail: string): string {
  return detail
    .split(" · ")
    .map((part) => {
      const status = part.match(/^Status: (.+) → (.+)$/);
      if (status) return `Status alterado de ${status[1]} para ${status[2]}`;

      const priority = part.match(/^Prioridade: (.+) → (.+)$/);
      if (priority) return `Prioridade alterada de ${priority[1]} para ${priority[2]}`;

      const team = part.match(/^Fila: (.+)$/);
      if (team) return `Fila alterada para ${team[1]}`;

      const equipment = part.match(/^Equipamento: (.+)$/);
      if (equipment) {
        return equipment[1].toLowerCase() === "nenhum"
          ? "Equipamento removido"
          : `Equipamento alterado para ${equipment[1]}`;
      }

      const sector = part.match(/^Setor: (.+)$/);
      if (sector) {
        return sector[1].toLowerCase() === "não informado"
          ? "Setor removido"
          : `Setor alterado para ${sector[1]}`;
      }

      return part;
    })
    .join(" · ");
}

export function describeEvent(kind: string, detail: string): string {
  switch (kind) {
    case "criado":
      return detail ? `Chamado aberto · ${detail}` : "Chamado aberto";
    case "atribuicao":
      return detail || "Responsável atualizado";
    case "resposta":
      return "Resposta publicada";
    case "nota_interna":
      return "Nota interna adicionada";
    default:
      return formatEventDetail(detail) || "Chamado atualizado";
  }
}
