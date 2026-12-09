import { requireStaff } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { EquipmentCategoryView } from "@/components/equipment-category-view";

export default async function MonitorEquipmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff();
  const scope = branchScope(user);
  const params = await searchParams;
  return (
    <EquipmentCategoryView
      category="monitor"
      error={typeof params.erro === "string" ? params.erro : null}
      ok={typeof params.ok === "string" ? params.ok : null}
      branchIds={scope ?? undefined}
      editingId={Number(params.editar ?? 0) || null}
      createOpen={params.modal === "novo"}
      filters={{
        q: typeof params.q === "string" ? params.q : undefined,
        status: typeof params.status === "string" ? params.status : undefined,
        responsavel: typeof params.responsavel === "string" ? params.responsavel : undefined,
        tipo: typeof params.tipo === "string" ? params.tipo : undefined,
        marca: typeof params.marca === "string" ? params.marca : undefined,
      }}
    />
  );
}
