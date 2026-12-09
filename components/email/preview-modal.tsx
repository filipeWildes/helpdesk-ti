import { emailCredentials, getEmailMessage } from "@/lib/email";
import { ModalForm } from "@/components/modal-form";
import { EmailPreviewPanel } from "./preview-panel";

/**
 * Prévia do e-mail em modal, aberta pela lista com `?ver=<id>`. O fechamento
 * volta para a própria lista, sem sair da caixa de origem.
 */
export function EmailPreviewModal({
  id,
  closeHref,
  feedback,
  hideSaveDraft = false,
}: {
  id: number;
  closeHref: string;
  /** Aviso da última ação, exibido dentro do modal (o banner da página fica atrás dele). */
  feedback?: { kind: "ok" | "erro"; text: string };
  /** Verdadeiro na tela de rascunhos, onde a prévia já está salva. */
  hideSaveDraft?: boolean;
}) {
  const message = getEmailMessage(id);
  if (!message) return null;
  const credentials = emailCredentials();

  return (
    <ModalForm
      label="Prévia do e-mail"
      title="Prévia do e-mail"
      description={message.subject}
      defaultOpen
      hideTrigger
      keepSearch
      keepOpenOnSubmit
      size="lg"
      closeHref={closeHref}
    >
      {feedback ? (
        <div
          className={`alert-inline ${
            feedback.kind === "ok" ? "alert-inline-success" : "alert-inline-error"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}
      <EmailPreviewPanel
        message={message}
        senderFallback={credentials.sender}
        origin="modal"
        hideSaveDraft={hideSaveDraft}
      />
    </ModalForm>
  );
}
