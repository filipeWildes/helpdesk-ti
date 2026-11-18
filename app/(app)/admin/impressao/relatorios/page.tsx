import { redirect } from "next/navigation";

export default async function LegacyPrintingReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const days = typeof params.dias === "string" ? `?dias=${params.dias}` : "";
  redirect(`/relatorios/insumos${days}`);
}
