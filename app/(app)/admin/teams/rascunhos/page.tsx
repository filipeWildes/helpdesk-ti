import { requireAdmin } from "@/lib/auth";
import { listChannels } from "@/lib/queries";
import { TEAMS_DRAFTS_PATH } from "@/lib/routes";
import { ChannelDrafts } from "@/components/channel-drafts";

/**
 * Caixa de rascunhos do Teams: os chamados preparados a partir dos chats 1:1
 * que ficaram salvos sem enviar à equipe. Fica no módulo Teams, ao lado da
 * caixa de entrada e da lixeira.
 */
export default async function TeamsDraftsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;
  const channels = listChannels();
  const channelSlug =
    (channels.find((channel) => channel.slug === "teams") ??
      channels.find((channel) => /teams/i.test(channel.name)))?.slug ?? "teams";

  return (
    <ChannelDrafts
      user={user}
      basePath={TEAMS_DRAFTS_PATH}
      channelSlug={channelSlug}
      title="Caixa de rascunhos do Teams"
      subtitle="nada é enviado à equipe até você confirmar."
      emptyTitle="Nenhum rascunho do Teams"
      emptyDescription="Na caixa de entrada do Teams, clique em “Gerar chamado” e feche a revisão para guardar o chamado como rascunho e continuar depois."
      params={params}
    />
  );
}
