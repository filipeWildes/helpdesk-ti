import { redirect } from "next/navigation";

/**
 * Equipamentos abre direto na lista de computadores. O painel de resumo saiu: as
 * categorias ficam no painel horizontal dentro da própria lista.
 */
export default async function EquipmentPage() {
  redirect("/admin/equipamentos/computadores");
}
