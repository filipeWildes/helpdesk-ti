import { redirect } from "next/navigation";

/** Endereço antigo do CSV de insumos. */
export async function GET(request: Request) {
  const search = new URL(request.url).search;
  redirect(`/relatorios/insumos/exportar${search}`);
}
