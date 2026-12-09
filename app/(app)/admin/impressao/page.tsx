import { redirect } from "next/navigation";

/** Insumos abre direto na lista de insumos de impressão. */
export default async function SuppliesDashboardPage() {
  redirect("/admin/impressao/lista");
}
