/**
 * Triagem de abertura de chamado: gera o título e enquadra categoria, prioridade,
 * criticidade, fila e equipamento a partir do texto digitado pelo solicitante.
 *
 * A IA externa é opcional e só refina a sugestão. As regras locais de
 * `lib/triage.ts` sempre rodam primeiro e continuam valendo quando não há chave,
 * quando o provedor falha ou quando o modelo devolve um valor fora do cadastro.
 */

import {
  aiTriageConfigs,
  requestAiTextRevisionChain,
  requestAiTriageChain,
  type AiProvider,
} from "./ai-triage";
import { listBranches, listCategories, listEquipment, listPriorities, listTeams } from "./queries";
import { isAiTriageEnabled, type AiTask } from "./settings";
import {
  suggestBranch,
  suggestEquipment,
  suggestSubject,
  suggestTriage,
  triagePriorityLabel,
  type TriagePriority,
} from "./triage";
import type { BranchRow, EquipmentRow, FormOption, TeamRow } from "./types";

export interface TicketIntake {
  subject: string;
  categoryId: number | null;
  categoryName: string;
  prioritySlug: string;
  priorityName: string;
  criticality: TriagePriority;
  teamId: number | null;
  teamName: string;
  equipmentId: number | null;
  equipmentName: string;
  /** Filial citada no relato; `null` mantém a filial do solicitante. */
  branchId: number | null;
  branchName: string;
  /** Origem da classificação aplicada ao chamado. */
  source: "ia" | "local";
  provider: AiProvider | null;
  confidence: number;
  reasons: string[];
  /** Valor total da requisição de compras em reais (caixa de entrada de e-mails). */
  purchaseAmount: number | null;
  /**
   * `false` quando a IA entende que a mensagem analisada (e-mail ou chat) não é
   * um pedido de suporte e não deve abrir chamado. Sempre `true` no formulário.
   */
  create: boolean;
}

interface CatalogCache {
  categories: Array<{ id: number; name: string; team_id: number | null }>;
  priorities: FormOption[];
  teams: TeamRow[];
  branches: BranchRow[];
}

function normalizeKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matchCategory(
  name: string | null | undefined,
  categories: CatalogCache["categories"],
): { id: number; name: string; team_id: number | null } | undefined {
  if (!name) return undefined;
  const key = normalizeKey(name);
  if (!key) return undefined;
  return (
    categories.find((category) => normalizeKey(category.name) === key) ??
    categories.find((category) => {
      const candidate = normalizeKey(category.name);
      return candidate.includes(key) || key.includes(candidate);
    })
  );
}

function matchPriority(
  value: string | null | undefined,
  priorities: FormOption[],
): FormOption | undefined {
  if (!value) return undefined;
  const key = normalizeKey(value);
  if (!key) return undefined;
  return (
    priorities.find((priority) => normalizeKey(priority.slug) === key) ??
    priorities.find((priority) => normalizeKey(priority.name) === key) ??
    priorities.find((priority) => normalizeKey(priority.name).includes(key))
  );
}

function matchTeam(
  name: string | null | undefined,
  teams: TeamRow[],
): TeamRow | undefined {
  if (!name) return undefined;
  const key = normalizeKey(name);
  if (!key) return undefined;
  return (
    teams.find((team) => normalizeKey(team.name) === key) ??
    teams.find((team) => {
      const candidate = normalizeKey(team.name);
      return candidate.includes(key) || key.includes(candidate);
    })
  );
}

/**
 * Filial devolvida pelo modelo: aceita o nome da filial ou “Cidade · Filial”.
 * Só vale quando o valor corresponde a uma filial do cadastro.
 */
function matchBranch(
  name: string | null | undefined,
  branches: BranchRow[],
): BranchRow | undefined {
  if (!name) return undefined;
  const key = normalizeKey(name);
  if (!key) return undefined;
  return (
    branches.find((branch) => normalizeKey(branch.name) === key) ??
    branches.find(
      (branch) => normalizeKey(`${branch.city_name} ${branch.name}`) === key,
    ) ??
    branches.find((branch) => {
      const candidate = normalizeKey(branch.name);
      return candidate.includes(key) || key.includes(candidate);
    })
  );
}

function toCriticality(value: string | null | undefined): TriagePriority | undefined {
  if (!value) return undefined;
  const key = normalizeKey(value);
  if (key.startsWith("crit") || key === "urgente") return "critica";
  if (key.startsWith("alt") || key === "high") return "alta";
  if (key.startsWith("med") || key === "normal" || key === "medium") return "media";
  if (key.startsWith("baix") || key === "low") return "baixa";
  return undefined;
}

/** Rótulo usado na interface para explicar de onde veio a classificação. */
export function triageEngineLabel(task: AiTask = "chamados"): string {
  const configs = aiTriageConfigs(task);
  if (!configs.length) return "regras locais de palavras-chave (nenhuma IA disponível)";
  if (!isAiTriageEnabled()) return "regras locais de palavras-chave (IA desativada)";
  if (configs.length === 1) return `IA (${configs[0].provider} · ${configs[0].model})`;
  return `IA (${configs.map((config) => config.provider).join(" → ")}; regras locais como reserva)`;
}

export function triageEngineEnabled(task: AiTask = "chamados"): boolean {
  return aiTriageConfigs(task).length > 0 && isAiTriageEnabled();
}

/**
 * Revisão opcional do relato pela IA, pedida na abertura do chamado.
 * Sem IA ativa ou em caso de falha, o texto original segue sem alteração.
 */
export async function reviseTicketDescription(
  text: string,
): Promise<{ text: string; revised: boolean }> {
  const configs = aiTriageConfigs();
  if (!configs.length || !isAiTriageEnabled()) return { text, revised: false };

  const revised = await requestAiTextRevisionChain(configs, text);
  return revised ? { text: revised.text, revised: true } : { text, revised: false };
}

/**
 * Classifica o relato do chamado. `equipment` deve vir filtrado pelo que aquele
 * usuário pode vincular, para que a sugestão nunca aponte um item de terceiros.
 */
export async function classifyTicketText(
  text: string,
  options: {
    equipment?: EquipmentRow[];
    requesterName?: string;
    /** Instruções do administrador para a análise das entradas (regras, não dados). */
    instructions?: string;
    /** Tarefa analisada (chamados, e-mails ou chats do Teams) — escolhe o provedor. */
    task?: AiTask;
  } = {},
): Promise<TicketIntake> {
  const categories = listCategories();
  const priorities = listPriorities();
  const teams = listTeams();
  const branches = listBranches();
  const equipment = options.equipment ?? listEquipment();

  const local = suggestTriage(text);
  const localCategory = matchCategory(local.category, categories);
  const localPriority = matchPriority(local.priority, priorities);
  const localTeam = matchTeam(local.teamHint, teams);
  const localEquipment = suggestEquipment(text, equipment);
  const localBranch = suggestBranch(text, branches);
  const fallbackPriority = localPriority ?? priorities[0];

  const result: TicketIntake = {
    subject: suggestSubject(text),
    categoryId: localCategory?.id ?? null,
    categoryName: localCategory?.name ?? "Sem categoria",
    prioritySlug: fallbackPriority?.slug ?? "media",
    priorityName: fallbackPriority?.name ?? "Média",
    criticality: local.criticality,
    teamId: localTeam?.id ?? localCategory?.team_id ?? null,
    teamName: localTeam?.name ?? "",
    equipmentId: localEquipment?.id ?? null,
    equipmentName: localEquipment?.name ?? "",
    branchId: localBranch?.id ?? null,
    branchName: localBranch?.name ?? "",
    source: "local",
    provider: null,
    confidence: 0.4,
    reasons: local.reasons,
    purchaseAmount: null,
    create: true,
  };

  const configs = aiTriageConfigs(options.task ?? "chamados");
  // Desligar a IA no painel do administrador volta a abertura às regras locais.
  if (!configs.length || !isAiTriageEnabled()) return result;

  const answer = await requestAiTriageChain(configs, text, {
    categories: categories.map((category) => category.name),
    teams: teams.map((team) => ({ id: team.id, name: team.name })),
    priorities: priorities.map((priority) => ({ slug: priority.slug, name: priority.name })),
    equipment: equipment.map((item) => ({
      id: item.id,
      name: item.name,
      asset_tag: item.asset_tag,
      model: item.model,
      // O responsável do cadastro ajuda o modelo a reconhecer o equipamento
      // quando o relato cita a pessoa em vez do patrimônio.
      user_name: item.user_name ?? "",
    })),
    branches: branches.map((branch) => ({
      id: branch.id,
      name: branch.name,
      city: branch.city_name,
    })),
    requesterName: options.requesterName,
  }, options.instructions);

  if (!answer) {
    return {
      ...result,
      reasons: [
        ...result.reasons,
        "Nenhuma IA respondeu; mantida a classificação por regras locais.",
      ],
    };
  }
  const payload = answer.payload;

  const aiCategory = matchCategory(payload.category, categories);
  const aiPriority = matchPriority(payload.priority, priorities);
  const aiTeam = matchTeam(payload.team, teams);
  const aiBranch = matchBranch(payload.branch, branches);
  const aiEquipmentId = Number(payload.equipment_id ?? 0) || 0;
  const aiEquipment = aiEquipmentId
    ? equipment.find((item) => item.id === aiEquipmentId)
    : undefined;
  const aiSubject = payload.subject?.trim() ?? "";
  const aiCriticality = toCriticality(payload.criticality);

  const validPriority = aiPriority ?? fallbackPriority;
  const validCriticality =
    aiCriticality ??
    (validPriority ? toCriticality(validPriority.slug) : undefined) ??
    local.criticality;

  return {
    subject: aiSubject.length >= 5 ? aiSubject.slice(0, 120) : result.subject,
    categoryId: aiCategory?.id ?? result.categoryId,
    categoryName: aiCategory?.name ?? result.categoryName,
    prioritySlug: validPriority?.slug ?? result.prioritySlug,
    priorityName: validPriority?.name ?? result.priorityName,
    criticality: validCriticality,
    teamId: aiTeam?.id ?? result.teamId,
    teamName: aiTeam?.name ?? result.teamName,
    equipmentId: aiEquipment?.id ?? result.equipmentId,
    equipmentName: aiEquipment?.name ?? result.equipmentName,
    branchId: aiBranch?.id ?? result.branchId,
    branchName: aiBranch?.name ?? result.branchName,
    source: "ia",
    provider: answer.config.provider,
    confidence: payload.confidence ?? 0.7,
    reasons: payload.reasons?.length ? payload.reasons : result.reasons,
    purchaseAmount:
      typeof payload.purchase_amount === "number" && payload.purchase_amount > 0
        ? payload.purchase_amount
        : null,
    create: payload.create !== false,
  };
}

/**
 * Relê a análise da IA enviada pelo modal do chamado. No envio os valores são
 * validados de novo contra o cadastro (categoria, prioridade, fila e
 * equipamento), então a análise só evita repetir a consulta ao provedor.
 */
export function parseIntakeAnalysis(raw: string): TicketIntake | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<TicketIntake>;
    if (!value || typeof value.subject !== "string") return null;
    if (value.source !== "ia" && value.source !== "local") return null;
    const criticality =
      value.criticality === "critica" ||
      value.criticality === "alta" ||
      value.criticality === "media" ||
      value.criticality === "baixa"
        ? value.criticality
        : "media";
    return {
      subject: value.subject,
      categoryId: typeof value.categoryId === "number" ? value.categoryId : null,
      categoryName: typeof value.categoryName === "string" ? value.categoryName : "",
      prioritySlug: typeof value.prioritySlug === "string" ? value.prioritySlug : "media",
      priorityName: typeof value.priorityName === "string" ? value.priorityName : "",
      criticality,
      teamId: typeof value.teamId === "number" ? value.teamId : null,
      teamName: typeof value.teamName === "string" ? value.teamName : "",
      equipmentId: typeof value.equipmentId === "number" ? value.equipmentId : null,
      equipmentName: typeof value.equipmentName === "string" ? value.equipmentName : "",
      branchId: typeof value.branchId === "number" ? value.branchId : null,
      branchName: typeof value.branchName === "string" ? value.branchName : "",
      source: value.source,
      provider: value.provider ?? null,
      confidence: typeof value.confidence === "number" ? value.confidence : 0.5,
      reasons: Array.isArray(value.reasons)
        ? value.reasons.filter((reason): reason is string => typeof reason === "string")
        : [],
      purchaseAmount:
        typeof value.purchaseAmount === "number" && value.purchaseAmount > 0
          ? value.purchaseAmount
          : null,
      create: value.create !== false,
    };
  } catch {
    return null;
  }
}

/** Texto curto com o enquadramento aplicado, usado no histórico do chamado. */
export function describeIntake(intake: TicketIntake): string {
  const engine =
    intake.source === "ia"
      ? `IA (${intake.provider})`
      : "regras locais de palavras-chave";
  return [
    `Classificação automática (${engine})`,
    `Categoria: ${intake.categoryName}`,
    `Criticidade: ${triagePriorityLabel(intake.criticality)}`,
    `Prioridade: ${intake.priorityName}`,
    `Fila: ${intake.teamName || "Sem fila"}`,
    `Equipamento: ${intake.equipmentName || "não identificado"}`,
    `Filial sugerida: ${intake.branchName || "a do solicitante"}`,
  ].join(" · ");
}
