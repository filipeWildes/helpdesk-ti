/**
 * Envio de e-mail pela API do Microsoft Graph (Microsoft 365).
 *
 * Autenticação por credenciais de cliente (server-to-server), sem interação do
 * usuário e sem SMTP. As credenciais vêm de Administração → Configurações → I.A.
 * (ou das variáveis AZURE_TENANT_ID, AZURE_CLIENT_ID e AZURE_CLIENT_SECRET).
 */

import fs from "node:fs";
import path from "node:path";
import { emailCredentials, type EmailMessageRecipient } from "./email";
import { UPLOAD_DIR } from "./uploads";

const TOKEN_URL = "https://login.microsoftonline.com";
const GRAPH_URL = "https://graph.microsoft.com/v1.0";
const SCOPE = "https://graph.microsoft.com/.default";

/** O envio direto do Graph aceita até 4 MB; deixamos margem para o HTML da mensagem. */
const MAX_ATTACHMENTS_BYTES = 3 * 1024 * 1024;

export interface EmailSendAttachment {
  file_name: string;
  stored_name: string;
  mime_type: string;
  size: number;
}

export interface EmailSendResult {
  ok: boolean;
  error: string;
  /** Remetente aceito pelo Graph (o efetivamente usado no envio). */
  sender?: string;
}

function describeFailure(status: number, detail: string): string {
  if (status === 401) {
    return "401 — o Microsoft 365 recusou as credenciais. Confira o ID do diretório, o ID do aplicativo e o segredo (e se o segredo não expirou).";
  }
  if (status === 403) {
    return "403 — o aplicativo não tem permissão para enviar e-mail. Confira a permissão Mail.Send (aplicativo) e o consentimento do administrador no Entra ID.";
  }
  if (status === 404) {
    return "404 — o remetente não foi encontrado no Exchange Online. Confira se o e-mail remetente tem caixa de correio ativa e licença do Microsoft 365.";
  }
  return `${status}${detail ? ` — ${detail}` : ""}`;
}

async function graphToken(): Promise<{ token: string | null; error: string }> {
  const credentials = emailCredentials();
  if (!credentials.tenantId || !credentials.clientId || !credentials.clientSecret) {
    return {
      token: null,
      error:
        "Credenciais incompletas. Preencha o ID do diretório, o ID do aplicativo e o segredo em Administração → Configurações → I.A.",
    };
  }

  const params = new URLSearchParams();
  params.append("client_id", credentials.clientId);
  params.append("client_secret", credentials.clientSecret);
  params.append("scope", SCOPE);
  params.append("grant_type", "client_credentials");

  let response: Response;
  try {
    response = await fetch(`${TOKEN_URL}/${credentials.tenantId}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    return {
      token: null,
      error: `Não foi possível alcançar o login da Microsoft: ${
        error instanceof Error ? error.message : "erro de rede"
      }`,
    };
  }

  const data = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !data.access_token) {
    const detail = (data.error_description ?? data.error ?? "").split("\n")[0].slice(0, 300);
    return { token: null, error: describeFailure(response.status, detail) };
  }

  return { token: data.access_token, error: "" };
}

/** Última conferência das credenciais do Graph: resultado guardado em memória. */
let graphCheck: { ok: boolean; error: string; checkedAt: number } | null = null;
const GRAPH_CHECK_TTL_MS = 5 * 60 * 1000;

/** Descarta o resultado guardado; a próxima conferência autentica de novo. */
export function resetGraphCheck(): void {
  graphCheck = null;
}

/**
 * Confere se as credenciais do Microsoft Graph estão cadastradas e autenticando
 * (tenant, aplicativo e segredo aceitos pelo login da Microsoft). O resultado fica
 * guardado por 5 minutos para não autenticar a cada abertura da tela.
 */
export async function checkGraphCredentials(
  force = false,
): Promise<{ ok: boolean; error: string }> {
  if (!force && graphCheck && Date.now() - graphCheck.checkedAt < GRAPH_CHECK_TTL_MS) {
    return { ok: graphCheck.ok, error: graphCheck.error };
  }

  const auth = await graphToken();
  graphCheck = { ok: Boolean(auth.token), error: auth.error, checkedAt: Date.now() };
  return { ok: graphCheck.ok, error: graphCheck.error };
}

function toGraphRecipients(recipients: EmailMessageRecipient[]) {
  return recipients.map((recipient) => ({
    emailAddress: {
      address: recipient.address,
      ...(recipient.name ? { name: recipient.name } : {}),
    },
  }));
}

/** Logo da assinatura, embutida na mensagem e referenciada como cid:dbs-logo. */
const LOGO_PATH = path.join(process.cwd(), "public", "brand", "dbs-logo.png");
const LOGO_CID = "dbs-logo";

/**
 * Anexo embutido da logo, quando o corpo do e-mail usa `src="cid:dbs-logo"`. Sem
 * isso a imagem da assinatura não aparece no destino.
 */
function logoAttachment(html: string): Record<string, unknown> | null {
  if (!html.includes(`cid:${LOGO_CID}`) || !fs.existsSync(LOGO_PATH)) return null;
  return {
    "@odata.type": "#microsoft.graph.fileAttachment",
    name: "dbs-logo.png",
    contentType: "image/png",
    contentBytes: fs.readFileSync(LOGO_PATH).toString("base64"),
    contentId: LOGO_CID,
    isInline: true,
  };
}

/** Lê os anexos de data/uploads e devolve o conteúdo em base64 para o Graph. */
function buildAttachments(attachments: EmailSendAttachment[]):
  | { files: Array<Record<string, unknown>>; error: string } {
  if (!attachments.length) return { files: [], error: "" };

  const total = attachments.reduce((sum, file) => sum + Math.max(0, file.size), 0);
  if (total > MAX_ATTACHMENTS_BYTES) {
    return {
      files: [],
      error: `Os anexos somam ${(total / 1024 / 1024).toFixed(1)} MB. O envio direto do Microsoft Graph aceita até 3 MB por mensagem; remova ou reduza os anexos.`,
    };
  }

  const files: Array<Record<string, unknown>> = [];
  for (const attachment of attachments) {
    // `stored_name` pode vir como caminho público (`/uploads/…`) ou URL do Blob.
    const storedName = attachment.stored_name.replace(/^\/uploads\//, "");
    if (!/^[a-zA-Z0-9._-]+$/.test(storedName)) continue;
    const filePath = path.join(UPLOAD_DIR, storedName);
    if (!fs.existsSync(filePath)) continue;
    const buffer = fs.readFileSync(filePath);
    files.push({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: attachment.file_name,
      contentType: attachment.mime_type || "application/octet-stream",
      contentBytes: buffer.toString("base64"),
    });
  }
  return { files, error: "" };
}

/** Um disparo do sendMail do Graph para um remetente. 202 confirma a entrega. */
async function postSendMail(
  token: string,
  sender: string,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; error: string }> {
  const url = `${GRAPH_URL}/users/${encodeURIComponent(sender)}/sendMail`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: `Não foi possível alcançar o Microsoft Graph: ${
        error instanceof Error ? error.message : "erro de rede"
      }`,
    };
  }

  // O Graph responde 202 Accepted quando aceita a mensagem para entrega.
  if (response.status === 202) return { ok: true, status: 202, error: "" };

  const detail = (await response.json().catch(() => ({}))) as {
    error?: { message?: string; code?: string };
  };
  const message = (detail.error?.message ?? detail.error?.code ?? "").slice(0, 300);
  return { ok: false, status: response.status, error: describeFailure(response.status, message) };
}

/** Envia a mensagem pelo endpoint sendMail do remetente configurado. */
export async function sendEmailViaGraph(input: {
  subject: string;
  html: string;
  recipients: EmailMessageRecipient[];
  cc?: EmailMessageRecipient[];
  attachments?: EmailSendAttachment[];
  /**
   * Remetente da mensagem: o endereço configurado quando quem envia é o
   * administrador primário; nos demais casos, o e-mail do cadastro.
   */
  sender?: string;
}): Promise<EmailSendResult> {
  if (!input.recipients.length) {
    return { ok: false, error: "Selecione pelo menos um destinatário antes de enviar." };
  }

  const credentials = emailCredentials();
  const sender = (input.sender ?? "").trim() || credentials.sender;
  if (!sender.includes("@")) {
    return {
      ok: false,
      error:
        "Nenhum e-mail remetente definido. Cadastre o e-mail do usuário em Usuários ou informe o endereço de reserva em Administração → Configurações → E-mail.",
    };
  }
  const auth = await graphToken();
  if (!auth.token) return { ok: false, error: auth.error };

  const built = buildAttachments(input.attachments ?? []);
  if (built.error) return { ok: false, error: built.error };

  const cc = (input.cc ?? []).filter(Boolean);
  const logo = logoAttachment(input.html);
  const files: Array<Record<string, unknown>> = logo ? [...built.files, logo] : built.files;
  const payload = {
    message: {
      subject: input.subject,
      body: { contentType: "HTML", content: input.html },
      toRecipients: toGraphRecipients(input.recipients),
      ...(cc.length ? { ccRecipients: toGraphRecipients(cc) } : {}),
      ...(files.length ? { attachments: files } : {}),
    },
    saveToSentItems: true,
  };

  const attempt = await postSendMail(auth.token, sender, payload);
  if (!attempt.ok) return { ok: false, error: attempt.error };
  return { ok: true, error: "", sender };
}
