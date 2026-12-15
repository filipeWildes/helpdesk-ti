import { saveTicketDraftAction } from "@/lib/actions";
import type { TicketDraft } from "@/lib/ticket-drafts";
import type { UserRow } from "@/lib/types";
import { ModalForm } from "./modal-form";
import { TicketConfirm } from "./ticket-confirm";
import { TicketCreateForm } from "./ticket-create-form";
import { TICKET_PENDING } from "./ticket-pending";

/**
 * Modais do fluxo de rascunho: a revisão antes do envio e a reabertura do
 * formulário para continuar editando. Eles abrem sobre a tela onde o rascunho
 * foi clicado — a lista de chamados ou a própria lista de rascunhos, que
 * informa o caminho dela em `basePath` e em `closeHref`.
 */
export function TicketDraftModals({
  user,
  reviewDraft,
  editDraft,
  basePath = "/chamados",
  closeHref,
  returnTo,
  returnPath,
}: {
  user: UserRow;
  /** Rascunho aberto para revisão (?rascunho=). */
  reviewDraft?: TicketDraft;
  /** Rascunho reaberto para edição (?editar=). */
  editDraft?: TicketDraft;
  /** Tela onde o modal abre; recebe o `?editar=` ao clicar em Editar chamado. */
  basePath?: string;
  /** Para onde voltar ao fechar/cancelar o modal. */
  closeHref?: string;
  /** Origem do fluxo (ex.: rascunhos), repassada às ações. */
  returnTo?: string;
  /** Página onde o modal foi aberto, repassada às ações. */
  returnPath?: string;
}) {
  return (
    <>
      {reviewDraft ? (
        <ModalForm
          label="Confirmar chamado"
          title="Confirmar chamado"
          description="Confira o relato e os anexos. O chamado só é aberto após clicar em Enviar chamado."
          defaultOpen
          hideTrigger
          closeHref={closeHref}
          closeAction={saveTicketDraftAction}
          closeFields={{
            draft_id: reviewDraft.id,
            ...(closeHref ? { return_path: closeHref } : {}),
          }}
        >
          <TicketConfirm
            draft={reviewDraft}
            returnTo={returnTo}
            returnPath={returnPath}
            editBasePath={basePath}
            canPickRequester={
              user.role !== "solicitante" &&
              (reviewDraft.payload.intakeSource === "email" ||
                reviewDraft.payload.intakeSource === "email-out" ||
                reviewDraft.payload.intakeSource === "whatsapp") &&
              !reviewDraft.payload.requesterLocked
            }
          />
        </ModalForm>
      ) : null}
      {editDraft ? (
        <ModalForm
          label="Novo chamado"
          title="Novo chamado"
          description="Revise os dados como estavam e envie quando estiver pronto."
          defaultOpen
          hideTrigger
          closeHref={closeHref}
          pendingMessage={TICKET_PENDING}
        >
          <TicketCreateForm
            user={user}
            returnTo={returnTo}
            returnPath={returnPath}
            draft={{ id: editDraft.id, payload: editDraft.payload }}
          />
        </ModalForm>
      ) : null}
    </>
  );
}
