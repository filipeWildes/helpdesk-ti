/**
 * Triagem local por palavras-chave.
 *
 * Não usa serviço externo nem envia o texto do chamado para terceiros. A sugestão é
 * apenas um ponto de partida: o administrador ou o técnico responsável revisa e aplica
 * categoria, fila, prioridade e equipamento pelas propriedades do chamado.
 */

export type TriagePriority = "critica" | "alta" | "media" | "baixa";

const CATEGORY_RULES: Array<{ category: string; terms: string[] }> = [
  {
    category: "Solicitação de Insumos",
    terms: [
      "solicitar toner",
      "solicito toner",
      "preciso de toner",
      "reposição de toner",
      "acabou o toner",
      "toner acabou",
      "solicitar tinta",
      "acabou a tinta",
      "reposição de tinta",
      "pedido de insumo",
      "solicitação de insumo",
      "solicitar insumo",
      "resma",
      "papel a4",
      "etiqueta",
    ],
  },
  {
    category: "Impressoras",
    terms: ["impressora", "toner", "tinta", "drum", "papel", "atolamento", "imprimir", "scanner"],
  },
  {
    category: "E-mail",
    terms: ["email", "e-mail", "outlook", "caixa postal", "spam", "mensagem", "smtp", "anexo"],
  },
  {
    category: "Rede e Internet",
    terms: ["wifi", "wi-fi", "internet", "rede", "vpn", "cabo", "switch", "roteador", "dns", "ip"],
  },
  {
    category: "Microsoft 365",
    terms: ["microsoft 365", "m365", "teams", "onedrive", "sharepoint", "office", "excel", "word"],
  },
  {
    category: "DBS Core",
    terms: ["dbs", "dbs core", "erp", "sistema de estoque", "baixa de estoque"],
  },
  {
    category: "Telefonia",
    terms: ["telefone", "ramal", "telefonia", "voip", "linha", "ligacao", "ligação"],
  },
  {
    category: "CFTV",
    terms: ["camera", "câmera", "cftv", "dvr", "gravacao", "gravação", "monitoramento"],
  },
  {
    category: "Backup e Recuperação",
    terms: ["backup", "restauracao", "restauração", "restaurar", "perda de dados", "arquivo perdido"],
  },
  {
    category: "Acessos e Permissões",
    terms: ["senha", "login", "acesso", "permissao", "permissão", "bloqueado", "conta", "autenticacao"],
  },
  {
    category: "Solicitação de Equipamentos",
    terms: ["novo notebook", "novo computador", "solicitar equipamento", "troca de equipamento", "celular novo"],
  },
  {
    category: "Solicitação de Software",
    terms: ["instalar programa", "instalar software", "licenca", "licença", "aplicativo", "software"],
  },
  {
    category: "Hardware",
    terms: ["notebook", "desktop", "computador", "mouse", "teclado", "monitor", "hd", "ssd", "memoria", "memória", "hardware"],
  },
];

const PRIORITY_RULES: Array<{ priority: TriagePriority; terms: string[] }> = [
  {
    priority: "critica",
    terms: [
      "urgente",
      "critico",
      "crítico",
      "parado",
      "parada",
      "fora do ar",
      "todos os usuarios",
      "todos os usuários",
      "nao consigo trabalhar",
      "não consigo trabalhar",
      "sistema caiu",
      "queda total",
    ],
  },
  {
    priority: "alta",
    terms: ["erro", "falha", "lento", "lenta", "nao funciona", "não funciona", "bloqueado", "sem acesso", "instabilidade"],
  },
  {
    priority: "baixa",
    terms: ["duvida", "dúvida", "quando possivel", "quando possível", "solicitacao", "solicitação", "melhoria", "orientacao"],
  },
];

const TEAM_HINTS: Array<{ team: string; categories: string[] }> = [
  { team: "Infraestrutura", categories: ["Rede e Internet", "CFTV", "Backup e Recuperação"] },
  { team: "Sistemas", categories: ["DBS Core"] },
  { team: "Suporte Nível 1", categories: ["E-mail", "Microsoft 365", "Acessos e Permissões", "Telefonia", "Hardware", "Impressoras"] },
];

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export const TRIAGE_PRIORITY_LABELS: Record<TriagePriority, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};

export function triagePriorityLabel(value: string): string {
  return TRIAGE_PRIORITY_LABELS[value as TriagePriority] ?? value;
}

/**
 * Procura a filial citada no relato pelo nome da filial ou pela cidade.
 *
 * A cidade só identifica a filial quando ela tem uma única unidade; quando há
 * várias, citar a cidade não basta e a triagem deixa a escolha para o formulário.
 */
export function suggestBranch(
  text: string,
  branches: Array<{ id: number; name: string; city_name: string }>,
): { id: number; name: string } | undefined {
  const body = normalize(text);
  let best: { id: number; name: string; score: number } | undefined;

  for (const branch of branches) {
    const name = normalize(branch.name).trim();
    const city = normalize(branch.city_name).trim();
    const sameCity = branches.filter((item) => normalize(item.city_name).trim() === city).length;
    const nameScore = name.length >= 3 && body.includes(name) ? 2 : 0;
    const cityScore = city.length >= 3 && body.includes(city) && sameCity === 1 ? 1 : 0;
    const score = nameScore + cityScore;
    if (score > 0 && (!best || score > best.score)) {
      best = { id: branch.id, name: branch.name, score };
    }
  }

  return best ? { id: best.id, name: best.name } : undefined;
}

export interface TriageSuggestion {
  category: string;
  priority: TriagePriority;
  /** Criticidade estimada; define a prioridade e o fator de SLA aplicados. */
  criticality: TriagePriority;
  teamHint: string;
  reasons: string[];
}

/** Classifica assunto + descrição em categoria, prioridade e uma pista de fila. */
export function suggestTriage(text: string): TriageSuggestion {
  const body = normalize(text);
  const reasons: string[] = [];
  let category = "Helpdesk";
  let bestMatches = 0;

  for (const rule of CATEGORY_RULES) {
    const matches = rule.terms.filter((term) => body.includes(normalize(term))).length;
    if (matches > bestMatches) {
      bestMatches = matches;
      category = rule.category;
    }
  }
  if (bestMatches > 0) reasons.push(`Categoria sugerida por ${bestMatches} termo(s) do chamado.`);

  let priority: TriagePriority = "media";
  for (const rule of PRIORITY_RULES) {
    if (rule.terms.some((term) => body.includes(normalize(term)))) {
      priority = rule.priority;
      break;
    }
  }
  reasons.push(`Criticidade estimada: ${TRIAGE_PRIORITY_LABELS[priority]}.`);

  const teamHint =
    TEAM_HINTS.find((item) => item.categories.includes(category))?.team ?? "Suporte Nível 1";

  return { category, priority, criticality: priority, teamHint, reasons };
}

const MAX_SUBJECT_LENGTH = 90;

/**
 * Gera o título do chamado a partir do relato do solicitante.
 *
 * Remove saudações e fórmulas de abertura comuns, usa a primeira frase e corta em
 * uma palavra inteira. O resultado é apenas uma sugestão: o formulário aceita um
 * título digitado manualmente.
 */
export function suggestSubject(text: string): string {
  let body = text.replace(/\s+/g, " ").trim();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const stripped = body.replace(
      /^(bom dia|boa tarde|boa noite|ol[aá]|oi|e a[ií]|prezad[oa]s?|pessoal|equipe(?: de ti| de suporte)?|suporte|ti)\b[\s,.:;!-]*/i,
      "",
    );
    if (stripped === body || stripped.trim().length === 0) break;
    body = stripped.trim();
  }

  const firstSentence = (body.match(/^[^.!?]+/) ?? [body])[0]
    .replace(/\s+/g, " ")
    .trim();

  let candidate = firstSentence;
  let truncated = false;
  if (candidate.length > MAX_SUBJECT_LENGTH) {
    const cut = candidate.slice(0, MAX_SUBJECT_LENGTH);
    const lastSpace = cut.lastIndexOf(" ");
    candidate = (lastSpace > 30 ? cut.slice(0, lastSpace) : cut).trim();
    truncated = true;
  }

  candidate = candidate.replace(/[\s,;:\-.–—]+$/, "").trim();
  if (truncated && candidate.length > 0) candidate = `${candidate}…`;
  if (candidate.length < 5) return "Chamado de suporte";
  return candidate.charAt(0).toUpperCase() + candidate.slice(1);
}

// Palavras que aparecem em qualquer relato ou nome de equipamento e não identificam nada.
const EQUIPMENT_STOPWORDS = new Set([
  "com",
  "sem",
  "para",
  "por",
  "dos",
  "das",
  "uma",
  "the",
  "and",
]);

function equipmentTokens(value: string): string[] {
  return normalize(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && !EQUIPMENT_STOPWORDS.has(token));
}

/**
 * Procura o equipamento citado pelo nome, modelo ou patrimônio.
 *
 * Exige mais de uma coincidência (ou o patrimônio/modelo exato), para não vincular
 * um item errado só porque o relato usou uma palavra comum como “notebook”.
 */
export function suggestEquipment(
  text: string,
  equipment: Array<{ id: number; name: string; asset_tag: string; model: string }>,
): { id: number; name: string } | undefined {
  const body = normalize(text);
  const compactBody = body.replace(/[^a-z0-9]+/g, "");
  let best: { id: number; name: string; score: number } | undefined;

  for (const item of equipment) {
    const tag = normalize(item.asset_tag).replace(/[^a-z0-9]+/g, "");
    const modelScore = equipmentTokens(item.model).filter((token) => body.includes(token)).length * 2;
    const nameScore = equipmentTokens(item.name).filter((token) => body.includes(token)).length;
    const score = (tag.length >= 3 && compactBody.includes(tag) ? 5 : 0) + modelScore + nameScore;

    if (score >= 2 && (!best || score > best.score)) {
      best = { id: item.id, name: item.name, score };
    }
  }

  return best ? { id: best.id, name: best.name } : undefined;
}
