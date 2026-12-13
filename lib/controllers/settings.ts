"use server";

/**
 * Ações de configuração do sistema (triagem por IA).
 *
 * Camada Controller — ver ARQUITETURA.md.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "../auth";
import { logActivity } from "../activity";
import { emailCredentials } from "../email";
import {
  EMAIL_INBOX_PATH,
  EMAIL_SETTINGS_PATH,
  TEAMS_INBOX_PATH,
  TEAMS_SETTINGS_PATH,
  WHATSAPP_SETTINGS_PATH,
} from "../routes";
import {
  AI_PROVIDER_TIMEOUT_MAX,
  AI_PROVIDER_TIMEOUT_MIN,
  DEFAULT_AI_PROVIDER_TIMEOUT_SECONDS,
  AI_TRIAGE_SETTING,
  activateAiApiKey,
  addAiApiKey,
  listAiApiKeys,
  removeAiApiKey,
  AI_TASKS,
  AI_PROVIDERS,
  setAiProviderEnabled,
  setAiProviderPriority,
  setAiProviderTimeouts,
  setEmailOutgoingInstructions,
  setMicrosoftConfigListed,
  setMicrosoftIntakeInstructions,
  setSetting,
  setTeamsIntakeInstructions,
  restoreSettingVersion,
  PROMPT_SETTING_LABELS,
  updateAiApiKey,
  aiProviderLabel,
  type AiProviderChoice,
} from "../settings";

export async function setAiTriageAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const enabled = String(formData.get("enabled") ?? "") === "1";

  setSetting(AI_TRIAGE_SETTING, enabled ? "1" : "0");
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: `Análise de chamados por IA ${enabled ? "ativada" : "desativada"}`,
    detail: `Preferência alterada por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath("/admin/configuracoes/ia");
  revalidatePath("/chamados/novo");
  revalidatePath("/chamados");
  revalidatePath("/");
  redirect(`/admin/configuracoes/ia?ok=${enabled ? "ativada" : "desativada"}`);
}

/** Caminho da tela de configuração, reusado nas ações da lista de chaves. */
const AI_SETTINGS_PATH = "/admin/configuracoes/ia";

/** Liga ou desliga uma I.A. do quadro de status dos serviços, sem apagar a chave. */
export async function setAiProviderEnabledAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const provider = String(formData.get("provider") ?? "").trim();
  const enabled = String(formData.get("enabled") ?? "") === "1";
  const known = AI_PROVIDERS.find((item) => item.value === provider);
  if (!known) redirect(`${AI_SETTINGS_PATH}?erro=provedor`);

  setAiProviderEnabled(provider as AiProviderChoice, enabled);
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: `Serviço de I.A. ${known.label} ${enabled ? "ativado" : "desativado"}`,
    detail: `${enabled ? "Ativado" : "Desativado"} por ${admin.name}. A chave e a prioridade salvas não mudam.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  redirect(`${AI_SETTINGS_PATH}?ok=${enabled ? "servico-ativado" : "servico-desativado"}`);
}

/** Tira a configuração da Microsoft da lista; o que está salvo não é apagado. */
export async function removeMicrosoftConfigAction(): Promise<void> {
  const admin = await requireAdmin();
  setMicrosoftConfigListed(false);
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Configuração da Microsoft removida da lista de configurações de API",
    detail: `Removida por ${admin.name}. A conta Microsoft vinculada, o prompt das análises das entradas e as credenciais do Graph continuam guardados.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(AI_SETTINGS_PATH);
  redirect(`${AI_SETTINGS_PATH}?ok=config-microsoft-removida`);
}

/**
 * Adiciona a configuração da Microsoft à lista de configurações de API pelo
 * botão “Cadastrar chave” do modelo API Microsoft em “Nova chave”. As
 * credenciais são salvas nos formulários do próprio modal; aqui só entra na
 * lista, sem mudar conta, prompt ou credenciais.
 */
export async function addMicrosoftConfigAction(): Promise<void> {
  const admin = await requireAdmin();
  if (!emailCredentials().configured) {
    redirect(`${AI_SETTINGS_PATH}?erro=microsoft-config`);
  }

  setMicrosoftConfigListed(true);
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Configuração da Microsoft adicionada à lista de configurações de API",
    detail: `Adicionada por ${admin.name}. A conta Microsoft vinculada, o prompt das análises das entradas e as credenciais do Graph ficam guardados.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  redirect(`${AI_SETTINGS_PATH}?ok=config-microsoft`);
}

/** Prioridade de I.A. de cada serviço: chamados, e-mails e chats do Teams. */
export async function setAiProvidersAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const chosen: string[] = [];

  for (const task of AI_TASKS) {
    const values: string[] = [];
    for (const position of [1, 2, 3]) {
      const value = String(formData.get(`provider_${position}_${task.value}`) ?? "").trim();
      if (value && value !== "auto") values.push(value);
    }

    const priority = setAiProviderPriority(task.value, values);
    if (!priority) redirect(`${AI_SETTINGS_PATH}?erro=provedor`);

    // Tempo de espera de cada posição: esgotado ele, a próxima I.A. assume.
    // Opção em “Nenhuma”: o campo fica desabilitado e não é enviado; vale o padrão.
    const timeouts = [1, 2, 3].map((position) => {
      const raw = String(formData.get(`timeout_${position}_${task.value}`) ?? "").trim();
      if (!raw) return DEFAULT_AI_PROVIDER_TIMEOUT_SECONDS;
      return Number.parseInt(raw, 10);
    });
    if (
      timeouts.some(
        (value) =>
          !Number.isFinite(value) ||
          value < AI_PROVIDER_TIMEOUT_MIN ||
          value > AI_PROVIDER_TIMEOUT_MAX,
      )
    ) {
      redirect(`${AI_SETTINGS_PATH}?erro=tempo`);
    }
    const savedTimeouts = setAiProviderTimeouts(task.value, timeouts);

    chosen.push(
      `${task.label}: ${
        priority.length
          ? `${priority.map(aiProviderLabel).join(" → ")} → regras locais`
          : "automático (chave em uso)"
      } · espera ${savedTimeouts.join("/")}s`,
    );
  }

  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Prioridade de IA de cada serviço alterada",
    detail: `${chosen.join(" · ")} — por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  redirect(`${AI_SETTINGS_PATH}?ok=provedores`);
}

/** Instruções do administrador para a análise de e-mails e chats do Teams. */
export async function saveMicrosoftIntakeInstructionsAction(
  formData: FormData,
): Promise<void> {
  const admin = await requireAdmin();
  const instructions = String(formData.get("instructions") ?? "").trim();
  if (instructions.length < 20) redirect(`${EMAIL_SETTINGS_PATH}?erro=instrucoes`);

  setMicrosoftIntakeInstructions(instructions, { id: admin.id, name: admin.name });
  // Salvar pela lista de configurações de API também inclui a configuração nela.
  setMicrosoftConfigListed(true);
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Instruções de análise das entradas atualizadas",
    detail: `O texto que orienta a IA ao ler os e-mails foi atualizado por ${admin.name} (${instructions.length} caracteres).`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  revalidatePath(EMAIL_SETTINGS_PATH);
  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  redirect(`${EMAIL_SETTINGS_PATH}?ok=instrucoes`);
}

/** Prompt dos e-mails de saída: vale para as respostas e requisições do módulo E-mail. */
export async function saveEmailOutgoingInstructionsAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const instructions = String(formData.get("instructions") ?? "").trim();
  if (instructions.length < 20) redirect(`${EMAIL_SETTINGS_PATH}?erro=instrucoes-saida`);

  setEmailOutgoingInstructions(instructions, { id: admin.id, name: admin.name });
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Prompt dos e-mails de saída atualizado",
    detail: `O texto que orienta a IA ao escrever os e-mails foi atualizado por ${admin.name} (${instructions.length} caracteres).`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(EMAIL_SETTINGS_PATH);
  redirect(`${EMAIL_SETTINGS_PATH}?ok=instrucoes-saida`);
}

/** Prompt salvo em Configurações do Teams: vale só para os chats 1:1 do Teams. */
export async function saveTeamsIntakeInstructionsAction(
  formData: FormData,
): Promise<void> {
  const admin = await requireAdmin();
  const instructions = String(formData.get("instructions") ?? "").trim();
  if (instructions.length < 20) redirect(`${TEAMS_SETTINGS_PATH}?erro=instrucoes`);

  setTeamsIntakeInstructions(instructions, { id: admin.id, name: admin.name });
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Prompt da análise dos chats do Teams atualizado",
    detail: `O texto que orienta a IA ao ler os chats 1:1 do Teams foi atualizado por ${admin.name} (${instructions.length} caracteres).`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  revalidatePath(TEAMS_SETTINGS_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  redirect(`${TEAMS_SETTINGS_PATH}?ok=instrucoes`);
}

/**
 * Volta um prompt para uma versão guardada no histórico. O texto atual entra no
 * histórico antes da troca, então a volta também pode ser desfeita.
 */
export async function restorePromptVersionAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const key = String(formData.get("key") ?? "").trim();
  const versionId = Number(formData.get("version") ?? 0);
  const back = String(formData.get("back") ?? "").trim();
  const target = back.startsWith("/admin/") ? back : AI_SETTINGS_PATH;

  if (!(key in PROMPT_SETTING_LABELS) || !Number.isFinite(versionId)) {
    redirect(`${target}?erro=versao`);
  }

  const restored = restoreSettingVersion(key, versionId, { id: admin.id, name: admin.name });
  if (!restored) redirect(`${target}?erro=versao`);

  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: `Prompt restaurado: ${PROMPT_SETTING_LABELS[key]}`,
    detail: `A versão de ${restored.created_at} voltou a valer (texto anterior guardado no histórico) — por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  revalidatePath(EMAIL_SETTINGS_PATH);
  revalidatePath(TEAMS_SETTINGS_PATH);
  revalidatePath(WHATSAPP_SETTINGS_PATH);
  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  redirect(`${target}?ok=prompt-restaurado`);
}

function revalidateAiSettings(): void {
  revalidatePath(AI_SETTINGS_PATH);
  revalidatePath("/chamados/novo");
  revalidatePath("/chamados");
  revalidatePath("/");
}

/**
 * Cadastra uma chave na lista. O valor fica apenas no servidor (banco local) e
 * nunca é registrado no log.
 */
export async function addAiKeyAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const label = String(formData.get("label") ?? "").trim();
  const apiKey = String(formData.get("api_key") ?? "").trim();

  if (apiKey.length < 20) redirect(`${AI_SETTINGS_PATH}?erro=chave-invalida`);

  const entry = addAiApiKey(label, apiKey);
  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Chave da API de IA cadastrada",
    detail: `Chave “${entry.label}” cadastrada por ${admin.name}. O valor não é registrado no log.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  redirect(`${AI_SETTINGS_PATH}?ok=chave-salva`);
}

/** Altera o nome ou substitui o valor de uma chave já cadastrada. */
export async function updateAiKeyAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const label = String(formData.get("label") ?? "").trim();
  const apiKey = String(formData.get("api_key") ?? "").trim();

  if (apiKey && apiKey.length < 20) redirect(`${AI_SETTINGS_PATH}?erro=chave-invalida`);

  const entry = updateAiApiKey(id, label, apiKey || null);
  if (!entry) redirect(`${AI_SETTINGS_PATH}?erro=chave-nao-encontrada`);

  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Chave da API de IA alterada",
    detail: `Chave “${entry.label}” alterada por ${admin.name}. O valor não é registrado no log.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  redirect(`${AI_SETTINGS_PATH}?ok=chave-atualizada`);
}

/** Remove uma chave da lista; se era a que estava em uso, a próxima assume. */
export async function deleteAiKeyAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const label = listAiApiKeys().find((entry) => entry.id === id)?.label ?? "Chave";

  if (!removeAiApiKey(id)) redirect(`${AI_SETTINGS_PATH}?erro=chave-nao-encontrada`);

  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Chave da API de IA removida",
    detail: `Chave “${label}” removida por ${admin.name}. A triagem passou a usar a próxima chave da lista ou as regras locais.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  redirect(`${AI_SETTINGS_PATH}?ok=chave-removida`);
}

/** Marca uma chave da lista como a que alimenta a análise por IA. */
export async function activateAiKeyAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const label = listAiApiKeys().find((entry) => entry.id === id)?.label ?? "Chave";

  if (!activateAiApiKey(id)) redirect(`${AI_SETTINGS_PATH}?erro=chave-nao-encontrada`);

  logActivity({
    kind: "sistema",
    action: "Configuração",
    summary: "Chave da API de IA em uso alterada",
    detail: `A triagem por IA passou a usar a chave “${label}”, por ${admin.name}.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidateAiSettings();
  redirect(`${AI_SETTINGS_PATH}?ok=chave-ativa`);
}
