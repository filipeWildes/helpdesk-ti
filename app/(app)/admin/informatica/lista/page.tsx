import { SupplyListView } from "@/components/supply-list-view";

export default async function ItSupplyListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <SupplyListView area="informatica" params={await searchParams} />;
}
