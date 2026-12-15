import { requireAdmin } from "@/lib/auth";
import { WHATSAPP_DRAFTS_PATH } from "@/lib/routes";
import { whatsappChannelSlug } from "@/lib/whatsapp";
import { ChannelDrafts } from "@/components/channel-drafts";

/**
 * Caixa de rascunhos do WhatsApp: os chamados preparados a partir das mensagens
 * recebidas que ficaram salvos sem enviar à equipe. Fica no módulo WhatsApp, ao
 * lado da caixa de entrada e da lixeira.
 */
export default async function WhatsappDraftsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;

  return (
    <ChannelDrafts
      user={user}
      basePath={WHATSAPP_DRAFTS_PATH}
      channelSlug={whatsappChannelSlug()}
      title="Caixa de rascunhos do WhatsApp"
      subtitle="nada é enviado à equipe até você confirmar."
      emptyTitle="Nenhum rascunho do WhatsApp"
      emptyDescription="Na caixa de entrada do WhatsApp, clique em “Gerar chamado” e feche a revisão para guardar o chamado como rascunho e continuar depois."
      params={params}
    />
  );
}
