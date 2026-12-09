import { SupplyListView } from "@/components/supply-list-view";

export default async function SupplyListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <SupplyListView area="impressao" params={await searchParams} />;
}
