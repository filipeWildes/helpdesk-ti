/**
 * Triagem de abertura de chamado: gera o título e enquadra categoria, prioridade,
 * criticidade, fila e equipamento a partir do texto digitado pelo solicitante.
 *
 * A IA externa é opcional e só refina a sugestão. As regras locais de
 * `lib/triage.ts` sempre rodam primeiro e continuam valendo quando não há chave,
 * quando o provedor falha ou quando o modelo devolve um valor fora do cadastro.
 */

import { aiTriageConfig, requestAiTriage, type AiProvider } from "./ai-triage";
import { listCategories, listEquipment, listPriorities, listTeams } from "./queries";
import { isAiTriageEnabled } from "./settings";
import {
  suggestEquipment,
  suggestSubject,
  suggestTriage,
  triagePriorityLabel,
  type TriagePriority,
} from "./triage";
import type { EquipmentRow, FormOption, TeamRow } from "./types";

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
  /** Origem da classificação aplicada ao chamado. */
  source: "ia" | "local";
  provider: AiProvider | null;
  confidence: number;
  reasons: string[];
}

interface CatalogCache {
  categories: Array<{ id: number; name: string; team_id: number | null }>;
  priorities: FormOption[];
  teams: TeamRow[];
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
export function triageEngineLabel(): string {
  const config = aiTriageConfig();
  if (!config) return "regras locais de palavras-chave (nenhuma IA configurada)";
  if (!isAiTriageEnabled()) return "regras locais de palavras-chave (IA desativada)";
  return `IA (${config.provider} · ${config.model})`;
}

export function triageEngineEnabled(): boolean {
  return Boolean(aiTriageConfig()) && isAiTriageEnabled();
}

/**
 * Classifica o relato do chamado. `equipment` deve vir filtrado pelo que aquele
 * usuário pode vincular, para que a sugestão nunca aponte um item de terceiros.
 */
export async function classifyTicketText(
  text: string,
  options: { equipment?: EquipmentRow[] } = {},
): Promise<TicketIntake> {
  const categories = listCategories();
  const priorities = listPriorities();
  const teams = listTeams();
  const equipment = options.equipment ?? listEquipment();

  const local = suggestTriage(text);
  const localCategory = matchCategory(local.category, categories);
  const localPriority = matchPriority(local.priority, priorities);
  const localTeam = matchTeam(local.teamHint, teams);
  const localEquipment = suggestEquipment(text, equipment);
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
    source: "local",
    provider: null,
    confidence: 0.4,
    reasons: local.reasons,
  };

  const config = aiTriageConfig();
  // Desligar a IA no painel do administrador volta a abertura às regras locais.
  if (!config || !isAiTriageEnabled()) return result;

  const payload = await requestAiTriage(config, text, {
    categories: categories.map((category) => category.name),
    teams: teams.map((team) => ({ id: team.id, name: team.name })),
    priorities: priorities.map((priority) => ({ slug: priority.slug, name: priority.name })),
    equipment: equipment.map((item) => ({
      id: item.id,
      name: item.name,
      asset_tag: item.asset_tag,
      model: item.model,
    })),
  });

  if (!payload) {
    return {
      ...result,
      reasons: [...result.reasons, "A IA não respondeu; mantida a classificação por regras locais."],
    };
  }

  const aiCategory = matchCategory(payload.category, categories);
  const aiPriority = matchPriority(payload.priority, priorities);
  const aiTeam = matchTeam(payload.team, teams);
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
    source: "ia",
    provider: config.provider,
    confidence: payload.confidence ?? 0.7,
    reasons: payload.reasons?.length ? payload.reasons : result.reasons,
  };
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
  ].join(" · ");
}
