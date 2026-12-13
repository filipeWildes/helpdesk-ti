/**
 * Avisos de operação: falhas de integração e prazos de SLA que precisam de ação.
 *
 * O painel lê esta lista a cada abertura. A ideia é que a falha apareça sozinha,
 * em vez de esperar alguém abrir a tela certa. Nenhum aviso envia mensagem: o
 * resumo por e-mail é disparado pelo botão do painel.
 */

import { getDb } from "./db";
import { emailCredentials } from "./email";
import { EMAIL_INBOX_PATH, EMAIL_SETTINGS_PATH, EMAIL_FAILED_PATH } from "./routes";
import {
  getSetting,
  isMicrosoftAutoSyncEnabled,
  microsoftAnalysisMinutes,
} from "./settings";

export type SystemAlertTone = "warning" | "danger";

export interface SystemAlert {
  /** Chave estável do aviso; o mesmo problema não aparece duas vezes. */
  key: string;
  tone: SystemAlertTone;
  title: string;
  description: string;
  href?: string;
  actionLabel?: string;
}

/** Data e hora curtas para o texto do aviso. */
function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toLocaleDateString("pt-BR")} ${date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

/** Avisos que o sistema consegue conferir sozinho, do mais grave ao menos grave. */
export function systemAlerts(now = Date.now()): SystemAlert[] {
  const db = getDb();
  const alerts: SystemAlert[] = [];

  // 1. E-mails que o Graph recusou: continuam em rascunhos, com o motivo.
  const failed = db
    .prepare(
      "SELECT COUNT(*) AS total FROM email_messages WHERE status = 'rascunho' AND length(trim(error)) > 0",
    )
    .get() as { total: number };
  if (failed.total > 0) {
    alerts.push({
      key: `email-failed:${failed.total}`,
      tone: "warning",
      title: `${failed.total} ${failed.total === 1 ? "e-mail não saiu" : "e-mails não saíram"}`,
      description:
        "O Microsoft 365 recusou o envio. A prévia continua salva, com o motivo e o botão de reenvio.",
      href: EMAIL_FAILED_PATH,
      actionLabel: "Abrir falhas",
    });
  }

  // 2. Sem credenciais do Graph, nenhum e-mail do módulo sai.
  const credentials = emailCredentials();
  if (!credentials.configured) {
    alerts.push({
      key: "graph-credentials",
      tone: "danger",
      title: "Envio de e-mail sem credenciais",
      description:
        "Faltam o ID do diretório, o ID do aplicativo ou o segredo do Microsoft Graph. Nenhum e-mail sai até preencher.",
      href: EMAIL_SETTINGS_PATH,
      actionLabel: "Configurar",
    });
  }

  // 3. Leitura automática parada: a última conclusão passou de duas vezes o intervalo.
  if (isMicrosoftAutoSyncEnabled()) {
    const last = Date.parse(getSetting("microsoft_last_sync_at") ?? "");
    const minutes = microsoftAnalysisMinutes();
    const limit = Math.max(2 * minutes, 60) * 60_000;
    if (Number.isFinite(last) && now - last > limit) {
      alerts.push({
        key: "graph-stale",
        tone: "warning",
        title: "Leitura de e-mails parada",
        description: `A última leitura concluída foi em ${shortDate(
          new Date(last).toISOString(),
        )}. O intervalo é de ${minutes} min e a leitura só roda depois que uma tela do sistema é aberta.`,
        href: EMAIL_INBOX_PATH,
        actionLabel: "Abrir caixa de entrada",
      });
    }
  }

  // 4. Conta Microsoft vinculada com erro na última leitura.
  const accounts = db
    .prepare(
      "SELECT COUNT(*) AS total FROM microsoft_accounts WHERE length(trim(last_error)) > 0",
    )
    .get() as { total: number };
  if (accounts.total > 0) {
    alerts.push({
      key: `graph-account-error:${accounts.total}`,
      tone: "danger",
      title: "Conta Microsoft com erro",
      description: `${accounts.total} ${
        accounts.total === 1 ? "conta vinculada registrou" : "contas vinculadas registraram"
      } erro na última leitura. Confira o motivo em Configurações de e-mail.`,
      href: EMAIL_SETTINGS_PATH,
      actionLabel: "Ver configuração",
    });
  }

  // 5. SLA estourado em chamado ainda aberto.
  const nowIso = new Date(now).toISOString();
  const sla = db
    .prepare(
      `SELECT COUNT(*) AS total FROM tickets
        WHERE status NOT IN ('resolvido', 'excluido')
          AND (
            (due_response_at IS NOT NULL AND due_response_at <> ''
              AND first_response_at IS NULL AND due_response_at < ?)
            OR
            (due_resolution_at IS NOT NULL AND due_resolution_at <> ''
              AND resolved_at IS NULL AND closed_at IS NULL AND due_resolution_at < ?)
          )`,
    )
    .get(nowIso, nowIso) as { total: number };
  if (sla.total > 0) {
    alerts.push({
      key: `sla-breached:${sla.total}`,
      tone: "danger",
      title: `${sla.total} ${sla.total === 1 ? "chamado com SLA estourado" : "chamados com SLA estourado"}`,
      description: "O prazo de resposta ou de solução passou e o chamado continua aberto.",
      href: "/chamados?status=abertos&sla=violado",
      actionLabel: "Ver chamados",
    });
  }

  return alerts;
}
