import { requireUser } from "@/lib/auth";
import { listDashboardBlockViews } from "@/lib/models/dashboard-blocks";
import { DashboardBuilder } from "@/components/dashboard-builder";

/**
 * Painel 2: criador de dashboard por usuário. Os quadros salvos são resolvidos no
 * servidor (com o recorte de filial do usuário) e a interface cuida do formulário.
 */
export default async function PanelTwoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const erro = typeof params.erro === "string" ? params.erro : "";
  const blocks = listDashboardBlockViews(user);

  return (
    <div>
      {erro === "dados" ? (
        <div className="alert-inline alert-inline-error mb-4">
          Não foi possível salvar o quadro: escolha um tipo e uma informação compatíveis com o seu
          acesso.
        </div>
      ) : null}

      <DashboardBuilder blocks={blocks} role={user.role} />
    </div>
  );
}
