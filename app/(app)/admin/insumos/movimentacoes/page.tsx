import { SupplyMovementsView } from "@/components/supply-movements-view";

/**
 * Movimentações de insumos: um único histórico e um único formulário para os
 * insumos de impressão e de informática, no mesmo nível de Informática e
 * Impressão na cascata de Insumos.
 */
export default async function SuppliesMovementsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <SupplyMovementsView area="todos" params={await searchParams} />;
}
