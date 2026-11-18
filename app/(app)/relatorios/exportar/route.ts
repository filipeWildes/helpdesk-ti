import { redirect } from "next/navigation";

/** Endereço antigo do CSV de chamados. */
export async function GET(request: Request) {
  const search = new URL(request.url).search;
  redirect(`/relatorios/chamados/exportar${search}`);
}
