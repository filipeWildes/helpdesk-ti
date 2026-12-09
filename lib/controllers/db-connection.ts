"use server";

/**
 * Ações da tela Banco de dados: conexão com o Turso e token do Vercel Blob.
 *
 * Camada Controller — ver ARQUITETURA.md. Nenhuma ação devolve o token para a tela:
 * só o estado (configurado, origem e resultado do teste).
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "../auth";
import { logActivity } from "../activity";
import {
  blobStoreUrl,
  clearConnection,
  connectionSource,
  saveConnection,
  testTursoConnection,
  tursoToken,
  tursoUrl,
} from "../db-connection";

const DATABASE_PATH = "/admin/backup";

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Aceita só endereços do Turso (libsql:// ou https://). */
function validUrl(value: string): boolean {
  return /^(libsql|https?):\/\/[^\s]+$/i.test(value);
}

/** Salva URL/token do Turso e o token do Blob no arquivo local (fora do banco). */
export async function saveDatabaseConnectionAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const url = text(formData.get("db_url"));
  const token = text(formData.get("db_token"));
  const blob = text(formData.get("blob_token"));
  const blobUrl = text(formData.get("blob_url"));
  const blobStoreId = text(formData.get("blob_store_id"));

  if (url && !validUrl(url)) {
    redirect(`${DATABASE_PATH}?erro=url`);
  }
  if (blobUrl && !/^https:\/\/[^\s]+$/i.test(blobUrl)) {
    redirect(`${DATABASE_PATH}?erro=blob-url`);
  }
  if (blobStoreId && !/^store_[a-zA-Z0-9]+$/i.test(blobStoreId)) {
    redirect(`${DATABASE_PATH}?erro=blob-store`);
  }

  const saving = Boolean(url || token || blob || blobUrl || blobStoreId);
  if (!saving) redirect(`${DATABASE_PATH}?ok=conexao-vazia`);

  saveConnection({ url, token, blobToken: blob, blobUrl, blobStoreId });
  logActivity({
    kind: "sistema",
    action: "Banco de dados",
    summary: "Credenciais da nuvem atualizadas",
    detail: `Endereço do Turso${url ? " e token" : ""}${
      blob ? " e token do Vercel Blob" : ""
    }${blobUrl ? " e endereço do Blob Store" : ""} salvos por ${
      admin.name
    }. O token não é exibido de novo na tela.`,
    actorId: admin.id,
    actorName: admin.name,
  });

  revalidatePath(DATABASE_PATH);
  redirect(`${DATABASE_PATH}?ok=conexao`);
}

/** Testa a conexão com o Turso usando os campos da tela (ou o que já está salvo). */
export async function testDatabaseConnectionAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const url = text(formData.get("db_url")) || tursoUrl();
  const token = text(formData.get("db_token")) || tursoToken();
  const result = await testTursoConnection(url, token);
  const params = new URLSearchParams({ teste: result.ok ? "ok" : "erro" });
  if (result.ok) {
    params.set("ms", String(result.ms));
    params.set("detalhe", result.message);
  } else {
    params.set("motivo", result.message);
  }
  revalidatePath(DATABASE_PATH);
  redirect(`${DATABASE_PATH}?${params.toString()}#conexao`);
}

/** Apaga o arquivo salvo pela tela; as variáveis de ambiente continuam valendo. */
export async function clearDatabaseConnectionAction(): Promise<void> {
  const admin = await requireAdmin();
  const source = connectionSource();
  clearConnection();
  logActivity({
    kind: "sistema",
    action: "Banco de dados",
    summary: "Credenciais da nuvem removidas",
    detail: `Endereço e tokens salvos pela tela foram apagados por ${admin.name}. ${
      source.url === "ambiente"
        ? "As variáveis de ambiente continuam valendo."
        : "O sistema volta ao banco local."
    }`,
    actorId: admin.id,
    actorName: admin.name,
  });
  revalidatePath(DATABASE_PATH);
  redirect(`${DATABASE_PATH}?ok=conexao-removida`);
}
