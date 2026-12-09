import { redirect } from "next/navigation";

/** Insumos abre direto na lista de insumos de informática. */
export default async function ItSuppliesDashboardPage() {
  redirect("/admin/informatica/lista");
}
