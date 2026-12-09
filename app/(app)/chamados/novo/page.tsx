import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTicketDraft } from "@/lib/ticket-drafts";
import { BackLink } from "@/components/back-link";
import { TicketCreateForm } from "@/components/ticket-create-form";
import { Card, PageHeader, buttonSecondary } from "@/components/ui";
import { Icon } from "@/components/icons";

export default async function NewTicketPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const rawError = typeof params.erro === "string" ? params.erro : null;
  const draftParam = typeof params.rascunho === "string" ? params.rascunho : null;
  const draft = draftParam ? getTicketDraft(Number(draftParam)) : undefined;

  // A revisão acontece em modal sobre a tela de onde a abertura começou.
  if (draft && draft.createdBy === user.id) redirect(`/chamados?rascunho=${draft.id}`);

  return (
    <>
      <PageHeader
        title="Novo chamado"
        subtitle="Escreva o relato do problema: o sistema gera o título e enquadra o chamado automaticamente."
        action={
          <BackLink fallback="/chamados" className={buttonSecondary}>
            <Icon name="voltar" className="h-4 w-4" /> Voltar
          </BackLink>
        }
      />

      {rawError ? (
        <div className="alert-inline alert-inline-error">
          {rawError === "config"
            ? "Nenhuma prioridade ou canal disponível no momento. Contate o administrador."
            : rawError === "campos"
              ? "Preencha os campos obrigatórios do formulário."
              : "Descreva o chamado com pelo menos 10 caracteres."}
        </div>
      ) : null}

      <Card className="p-6">
        <TicketCreateForm user={user} />
      </Card>
    </>
  );
}
