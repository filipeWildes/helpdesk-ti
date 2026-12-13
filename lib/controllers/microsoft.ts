"use server";

/**
 * Ações da conta Microsoft e da entrada de chamados pelo Microsoft 365.
 *
 * Camada Controller — ver ARQUITETURA.md. Cada usuário vincula a própria conta
 * corporativa; a leitura dos e-mails e dos chats do Teams e a abertura dos
 * chamados ficam registradas no log geral, sem registrar token nem mensagem.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "../activity";
import { requireAdmin, requireUser } from "../auth";
import { formReturnPath, withQuery } from "../return-path";
import {
  AI_SETTINGS_PATH,
  EMAIL_DISMISSED_PATH,
  EMAIL_INBOX_PATH,
  EMAIL_OUTBOX_PATH,
  EMAIL_SETTINGS_PATH,
  TEAMS_DISMISSED_PATH,
  TEAMS_INBOX_PATH,
  TEAMS_SETTINGS_PATH,
  WHATSAPP_DISMISSED_PATH,
  WHATSAPP_INBOX_PATH,
} from "../routes";
import {
  disconnectMicrosoftAccount,
  setMicrosoftAutoSync,
  setMicrosoftRedirectUri,
} from "../microsoft";
import {
  createIntakeTicketDraft,
  dismissIntakeItem,
  prepareIntakeTicket,
  purgeDismissedIntakeItem,
  restoreDismissedIntakeItem,
  syncMicrosoftIntake,
  syncWhatsappIntake,
} from "../microsoft-intake";
import {
  setMicrosoftAnalysisMinutes,
  setMicrosoftConfigLabel,
  setMicrosoftConfigListed,
  setTeamsAnalysisMinutes,
} from "../settings";

/**
 * Salva o endereço de retorno fixo do login (o mesmo cadastrado no Entra ID).
 * Em branco, o endereço volta a ser montado com o host de cada requisição.
 */
export async function saveMicrosoftRedirectUriAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const back = formReturnPath(formData) ?? AI_SETTINGS_PATH;
  const uri = String(formData.get("redirect_uri") ?? "").trim();

  // O endereço precisa ser o caminho de retorno do sistema; qualquer diferença
  // no Azure devolve AADSTS50011 (redirect URI não corresponde).
  if (uri && !/^https?:\/\/[^\s/]+\/api\/microsoft\/callback$/i.test(uri)) {
    redirect(withQuery(back, "erro=microsoft-redirect"));
  }

  setMicrosoftRedirectUri(uri);
  logActivity({
    kind: "sistema",
    action: "Conta Microsoft",
    summary: uri
      ? "Endereço de retorno do login Microsoft definido"
      : "Endereço de retorno do login Microsoft voltou ao host da requisição",
    detail: `${uri || "(automático, pelo host da requisição)"} ajustado por ${admin.name}. Este mesmo endereço precisa estar em Autenticação → Web no Entra ID.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(AI_SETTINGS_PATH);
  redirect(withQuery(back, "ok=microsoft-redirect"));
}

/** Remove o vínculo e os tokens guardados; nada é apagado na Microsoft. */
export async function disconnectMicrosoftAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const back = formReturnPath(formData) ?? AI_SETTINGS_PATH;
  if (disconnectMicrosoftAccount(user.id)) {
    logActivity({
      kind: "sistema",
      action: "Conta Microsoft",
      summary: `${user.name} desconectou a conta Microsoft`,
      detail:
        "Os tokens guardados no servidor foram apagados. A análise automática das entradas deste usuário para até ele vincular a conta de novo.",
      actorId: user.id,
      actorName: user.name,
      userId: user.id,
      userName: user.name,
    });
  }

  revalidatePath(AI_SETTINGS_PATH);
  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  redirect(withQuery(back, "ok=microsoft-desconectada"));
}

/** Liga ou desliga a análise automática das entradas deste usuário. */
export async function toggleMicrosoftAutoSyncAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const back = formReturnPath(formData) ?? AI_SETTINGS_PATH;
  const enabled = String(formData.get("enabled") ?? "") === "1";
  setMicrosoftAutoSync(user.id, enabled);

  logActivity({
    kind: "sistema",
    action: "Conta Microsoft",
    summary: `Análise automática das entradas ${enabled ? "ativada" : "desativada"}`,
    detail: `${user.name} ${enabled ? "ligou" : "desligou"} a leitura automática dos e-mails e chats do Teams deste cadastro.`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });

  revalidatePath(AI_SETTINGS_PATH);
  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  redirect(withQuery(back, "ok=microsoft-sincronizacao"));
}

/** Salva o tempo entre as análises automáticas (1 a 1.440 minutos). */
export async function setMicrosoftAnalysisMinutesAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const back = formReturnPath(formData) ?? EMAIL_SETTINGS_PATH;
  const minutes = Number.parseInt(String(formData.get("minutos") ?? ""), 10);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
    redirect(withQuery(back, "erro=intervalo"));
  }

  const saved = setMicrosoftAnalysisMinutes(minutes);
  logActivity({
    kind: "sistema",
    action: "Entrada de chamados",
    summary: "Tempo de análise das entradas alterado",
    detail: `${admin.name} definiu uma passagem da análise automática a cada ${saved} minuto(s).`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(AI_SETTINGS_PATH);
  revalidatePath(EMAIL_SETTINGS_PATH);
  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  redirect(withQuery(back, `ok=intervalo&minutos=${saved}`));
}

/** Salva o tempo entre as análises automáticas dos chats do Teams (1 a 1.440 minutos). */
export async function setTeamsAnalysisMinutesAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const back = formReturnPath(formData) ?? TEAMS_SETTINGS_PATH;
  const minutes = Number.parseInt(String(formData.get("minutos") ?? ""), 10);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
    redirect(withQuery(back, "erro=intervalo"));
  }

  const saved = setTeamsAnalysisMinutes(minutes);
  logActivity({
    kind: "sistema",
    action: "Entrada de chamados",
    summary: "Tempo de análise dos chats do Teams alterado",
    detail: `${admin.name} definiu uma passagem da análise automática dos chats do Teams a cada ${saved} minuto(s).`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(TEAMS_SETTINGS_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  redirect(withQuery(back, `ok=intervalo&minutos=${saved}`));
}

/** Salva o nome da configuração da Microsoft na lista de configurações de API. */
export async function saveMicrosoftConfigLabelAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const back = formReturnPath(formData) ?? AI_SETTINGS_PATH;
  const label = String(formData.get("label") ?? "").trim();
  if (label.length < 2) redirect(withQuery(back, "erro=microsoft-nome"));

  const saved = setMicrosoftConfigLabel(label);
  setMicrosoftConfigListed(true);
  logActivity({
    kind: "sistema",
    action: "Conta Microsoft",
    summary: `Nome da configuração da Microsoft: ${saved}`,
    detail: `${admin.name} renomeou a configuração da Microsoft na lista de configurações de API. As credenciais, a conta e o prompt continuam os mesmos.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(AI_SETTINGS_PATH);
  revalidatePath(EMAIL_SETTINGS_PATH);
  redirect(withQuery(back, "ok=microsoft-nome"));
}

/** Caixa de entrada que mostra o resultado de cada origem lida. */
function inboxPath(
  source: "email" | "email-out" | "teams" | "whatsapp" | "ambos",
): string {
  if (source === "teams") return TEAMS_INBOX_PATH;
  if (source === "email-out") return EMAIL_OUTBOX_PATH;
  if (source === "whatsapp") return WHATSAPP_INBOX_PATH;
  return EMAIL_INBOX_PATH;
}

/** Origem vinda do formulário, restrita aos canais com lixeira própria. */
function dismissedSource(value: FormDataEntryValue | null): "email" | "teams" | "whatsapp" {
  const raw = String(value ?? "");
  return raw === "teams" || raw === "whatsapp" ? raw : "email";
}

/** Lixeira de dispensados de cada canal. */
function dismissedPath(source: "email" | "teams" | "whatsapp"): string {
  if (source === "teams") return TEAMS_DISMISSED_PATH;
  if (source === "whatsapp") return WHATSAPP_DISMISSED_PATH;
  return EMAIL_DISMISSED_PATH;
}

/**
 * Prepara o chamado da entrada: a IA lê a mensagem e todo o histórico de
 * respostas e encaminhamentos relacionados (e-mail) ou do chat 1:1 (Teams) e
 * guarda a análise. Em seguida abre a confirmação do chamado já preenchida, na
 * lista de chamados: o administrador/técnico confere e envia, e o formulário de
 * edição só aparece em “Editar chamado”. Nada é criado antes desse envio.
 */
export async function generateIntakeTicketAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.role === "solicitante") redirect("/chamados");
  const id = Number(formData.get("id") ?? 0);
  const rawOrigem = String(formData.get("origem") ?? "");
  const origem =
    rawOrigem === "teams" || rawOrigem === "email-out" || rawOrigem === "whatsapp"
      ? rawOrigem
      : "email";
  const inbox = inboxPath(origem);
  const result = await prepareIntakeTicket({ userId: user.id, itemId: id });

  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(EMAIL_OUTBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  revalidatePath(WHATSAPP_INBOX_PATH);

  if (!result.ok) {
    logActivity({
      kind: "sistema",
      action: "Entrada de chamados",
      summary: `A IA não analisou a entrada #${id}`,
      detail: result.error,
      actorId: user.id,
      actorName: user.name,
      userId: user.id,
      userName: user.name,
    });
    // O motivo vai na URL para a caixa de entrada explicar o que aconteceu de fato.
    redirect(`${inbox}?erro=entrada&motivo=${result.failure ?? "conta"}`);
  }

  // A entrada já tem chamado: a lista mostra o número, não o botão.
  if (result.ticketId) redirect(inbox);

  // A confirmação do chamado abre primeiro; o formulário de edição só aparece
  // quando o administrador/técnico clica em “Editar chamado”.
  const draftId = createIntakeTicketDraft(user.id, id);
  if (!draftId) redirect(`${inbox}?erro=entrada&motivo=registro`);
  redirect(`/chamados?rascunho=${draftId}&retorno=${encodeURIComponent(inbox)}`);
}

/**
 * Dispensa a entrada da caixa de entrada: a mensagem sai da lista sem abrir
 * chamado. No e-mail ela passa a aparecer em E-mail dispensados, de onde pode
 * voltar; no WhatsApp e no Teams fica fora da lista até chegar mensagem nova.
 */
export async function dismissIntakeItemAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.role === "solicitante") redirect("/chamados");
  const id = Number(formData.get("id") ?? 0);
  const origem = String(formData.get("origem") ?? "email");
  const inbox = inboxPath(
    origem === "whatsapp" || origem === "teams" || origem === "email-out" ? origem : "email",
  );
  const done = dismissIntakeItem({ userId: user.id, itemId: id });

  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  revalidatePath(WHATSAPP_INBOX_PATH);
  revalidatePath(EMAIL_DISMISSED_PATH);
  redirect(done ? inbox + "?ok=dispensado" : inbox + "?erro=entrada&motivo=registro");
}

/** Devolve a entrada dispensada para a caixa de entrada do canal de origem. */
export async function restoreDismissedIntakeItemAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const source = dismissedSource(formData.get("origem"));
  const dismissed = dismissedPath(source);
  if (user.role !== "admin") redirect(EMAIL_INBOX_PATH);
  const id = Number(formData.get("id") ?? 0);
  restoreDismissedIntakeItem({ userId: user.id, itemId: id });

  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  revalidatePath(WHATSAPP_INBOX_PATH);
  revalidatePath(dismissed);
  redirect(dismissed + "?ok=restaurado");
}

/** Exclui definitivamente uma entrada dispensada; ela não volta para a caixa de entrada. */
export async function purgeDismissedIntakeItemAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const source = dismissedSource(formData.get("origem"));
  const dismissed = dismissedPath(source);
  if (user.role !== "admin") redirect(EMAIL_INBOX_PATH);
  const id = Number(formData.get("id") ?? 0);
  purgeDismissedIntakeItem({ userId: user.id, itemId: id });

  revalidatePath(dismissed);
  redirect(dismissed + "?ok=excluido");
}

/** Lê as entradas novas agora e registra na lista; a página mostra o resumo. */
export async function syncMicrosoftIntakeAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const raw = String(formData.get("origem") ?? "");
  const source =
    raw === "email" || raw === "teams" || raw === "email-out" || raw === "whatsapp"
      ? raw
      : "ambos";

  const result =
    source === "whatsapp"
      ? await syncWhatsappIntake({ userId: user.id, limit: 10 })
      : await syncMicrosoftIntake({ userId: user.id, source, limit: 5 });
  // Cada caixa de entrada mostra o resultado da própria origem.
  const inbox = inboxPath(source);

  revalidatePath("/chamados");
  revalidatePath("/", "layout");
  revalidatePath(EMAIL_INBOX_PATH);
  revalidatePath(EMAIL_OUTBOX_PATH);
  revalidatePath(TEAMS_INBOX_PATH);
  revalidatePath(WHATSAPP_INBOX_PATH);

  if (!result.ok) {
    logActivity({
      kind: "sistema",
      action: "Entrada de chamados",
      summary: `Falha ao ler as entradas do Microsoft 365 de ${user.name}`,
      detail: result.error,
      actorId: user.id,
      actorName: user.name,
      userId: user.id,
      userName: user.name,
    });
    redirect(`${inbox}?erro=entrada`);
  }

  redirect(`${inbox}?ok=${result.created}`);
}
