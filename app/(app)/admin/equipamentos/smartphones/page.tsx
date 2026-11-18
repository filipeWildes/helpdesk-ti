import { requireAdmin } from "@/lib/auth";
import { EquipmentCategoryView } from "@/components/equipment-category-view";

export default async function SmartphonesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  return (
    <EquipmentCategoryView
      category="smartphone"
      error={typeof params.erro === "string" ? params.erro : null}
      ok={typeof params.ok === "string" ? params.ok : null}
      editingId={Number(params.editar ?? 0) || null}
      createOpen={params.modal === "novo"}
      filters={{
        q: typeof params.q === "string" ? params.q : undefined,
        status: typeof params.status === "string" ? params.status : undefined,
        responsavel: typeof params.responsavel === "string" ? params.responsavel : undefined,
        tipo: typeof params.tipo === "string" ? params.tipo : undefined,
      }}
    />
  );
}
