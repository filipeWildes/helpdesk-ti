/** Peças de leitura compartilhadas entre painéis e relatórios. */

export interface Breakdown {
  label: string;
  value: number;
}

/** Conta ocorrências e devolve do maior para o menor, com empate alfabético. */
export function tally(values: string[]): Breakdown[] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt-BR"));
}
