import { Card, buttonPrimary } from "@/components/ui";
import { Icon } from "@/components/icons";
import { CloseTabButton } from "@/components/close-tab-button";

/**
 * Retorno do login da Microsoft: uma página simples, fora do sistema, que só
 * informa se a conta foi vinculada e pede para fechar a aba. A tela que ficou
 * aberta consulta o status sozinha e muda para “Vinculada”.
 */
export default async function MicrosoftConnectedPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const ok = params.ok === "1";
  const motivo = typeof params.motivo === "string" ? params.motivo : "";

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-100 px-4 py-10">
      <Card className="w-full max-w-md p-8 text-center">
        <span
          className={`mx-auto grid h-12 w-12 place-items-center rounded-full ${
            ok ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
          }`}
        >
          <Icon name={ok ? "check" : "fechar"} className="h-6 w-6" />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-slate-900">
          {ok ? "Conta Microsoft conectada" : "Não foi possível conectar a conta"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {ok
            ? "Você já está logado. Pode fechar esta aba e voltar para o sistema: o status atualiza sozinho na tela que ficou aberta."
            : motivo || "A autorização não foi concluída. Feche esta aba e tente conectar de novo."}
        </p>
        <div className="mt-6 flex justify-center">
          <CloseTabButton className={buttonPrimary} />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Se a aba não fechar, feche pelo X do navegador.
        </p>
      </Card>
    </main>
  );
}
