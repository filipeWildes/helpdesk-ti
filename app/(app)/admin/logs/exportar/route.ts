import { redirect } from "next/navigation";

/** Endereço antigo do CSV do log: agora a exportação fica em Relatórios. */
export async function GET(request: Request) {
  const search = new URL(request.url).search;
  redirect(`/relatorios/logs/exportar${search}`);
}
