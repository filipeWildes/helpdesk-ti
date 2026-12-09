import { redirect } from "next/navigation";
import { SUPPLIES_MOVEMENTS_PATH } from "@/lib/routes";

/** Endereço antigo: as movimentações dos insumos agora ficam na tela única. */
export default function ItSuppliesMovementsPage() {
  redirect(SUPPLIES_MOVEMENTS_PATH);
}
