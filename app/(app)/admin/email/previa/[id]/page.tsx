import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { emailCredentials, getEmailMessage } from "@/lib/email";
import { Card, PageHeader, buttonSecondary } from "@/components/ui";
import { Icon } from "@/components/icons";
import { EmailPreviewPanel } from "@/components/email/preview-panel";

const OK_MESSAGES: Record<string, string> = {
  salvo: "Prévia atualizada.",
  gerado: "Corpo gerado novamente com o modelo, os anexos e a IA atuais.",
};

const ERROR_MESSAGES: Record<string, string> = {
  "sem-remetente":
    "Esta conta não tem e-mail no cadastro, então não pode enviar e-mail. Peça ao administrador para preencher o e-mail do seu cadastro; o e-mail remetente configurado não é usado como reserva.",
  envio:
    "O Microsoft 365 não aceitou o envio. A prévia continua salva nos rascunhos; confira o detalhe abaixo e as configurações de credenciais.",
  conteudo: "Informe um assunto e um corpo com pelo menos 10 caracteres.",
  destinatario: "Confira o e-mail extra: um dos endereços informados é inválido.",
  "sem-destinatario": "Selecione ou informe pelo menos um destinatário direto (Para) antes de salvar.",
  prazo: "Informe a data desejada quando o prazo for “data especificada”.",
  destinatarios:
    "Este tipo de e-mail ainda não tem destinatários configurados. Cadastre-os no próprio modelo, em Administração → Configurações → E-mail, e clique em “Gerar novamente”.",
  modelo: "O modelo ou a categoria deste e-mail não está mais disponível.",
};

/**
 * Prévia em página inteira. É o destino das ações quando a prévia é aberta
 * diretamente pelo endereço; nas caixas, a mesma prévia abre em modal.
 */
export default async function EmailPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const { id } = await params;
  const query = await searchParams;
  const pick = (key: string) => (typeof query[key] === "string" ? (query[key] as string) : "");

  const message = getEmailMessage(Number(id));
  if (!message) notFound();

  const credentials = emailCredentials();
  const erro = pick("erro");
  const ok = pick("ok");
  const listHref =
    message.status === "enviado"
      ? "/admin/email/enviados"
      : message.status === "excluido"
        ? "/admin/email/excluidos"
        : "/admin/email/rascunhos";

  return (
    <>
      <PageHeader
        title="Prévia do e-mail"
        subtitle={message.subject}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={listHref} className={buttonSecondary}>
              <Icon name="voltar" className="h-4 w-4" />
              Voltar à caixa
            </Link>
            <Link href={`${listHref}?ver=${message.id}`} className={buttonSecondary}>
              <Icon name="olho" className="h-4 w-4" />
              Abrir em modal
            </Link>
          </div>
        }
      />

      {ok && OK_MESSAGES[ok] ? (
        <div className="alert-inline alert-inline-success">{OK_MESSAGES[ok]}</div>
      ) : null}

      {erro && ERROR_MESSAGES[erro] ? (
        <div className="alert-inline alert-inline-error">{ERROR_MESSAGES[erro]}</div>
      ) : null}

      <Card className="p-5">
        <EmailPreviewPanel
          message={message}
          senderFallback={credentials.sender}
          origin="page"
        />
      </Card>
    </>
  );
}
