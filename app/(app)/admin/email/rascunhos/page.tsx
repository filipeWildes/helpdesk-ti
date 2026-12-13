import { requireAdmin } from "@/lib/auth";
import { listEmailMessages } from "@/lib/email";
import { Card, EmptyState, PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { EmailMessageTable } from "@/components/email/message-table";
import { EmailPreviewModal } from "@/components/email/preview-modal";

const PATH = "/admin/email/rascunhos";

const OK_MESSAGES: Record<string, string> = {
  rascunho: "Prévia salva. Ela continua disponível aqui até ser enviada ou excluída.",
  excluido: "E-mail movido para a caixa de excluídos.",
  gerado: "Prévia gerada. Revise o texto, os destinatários, o prazo e os anexos antes de enviar.",
  salvo: "Prévia atualizada com as alterações.",
};

const ERROR_MESSAGES: Record<string, string> = {
  "sem-remetente":
    "Esta conta não tem e-mail no cadastro, então não pode enviar e-mail. Peça ao administrador para preencher o e-mail do seu cadastro; o e-mail remetente configurado não é usado como reserva.",
  "nao-encontrado": "Este e-mail não está mais disponível. Atualize a página e tente novamente.",
  conteudo: "Informe um assunto e um corpo com pelo menos 10 caracteres.",
  destinatario: "Confira o e-mail extra: um dos endereços informados é inválido.",
  "sem-destinatario": "Selecione ou informe pelo menos um destinatário direto (Para) antes de salvar.",
  prazo: "Informe a data desejada quando o prazo for “data especificada”.",
  envio:
    "O Microsoft 365 não aceitou o envio. A prévia continua salva nos rascunhos; confira o detalhe na prévia.",
  destinatarios:
    "Este tipo de e-mail ainda não tem destinatários configurados. Cadastre-os no próprio modelo, em Administração → Configurações → E-mail, e clique em “Gerar novamente”.",
};

/** Rascunhos de e-mail: toda prévia gerada fica aqui até o envio ou a exclusão. */
export default async function EmailDraftsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : "";
  const erro = typeof params.erro === "string" ? params.erro : "";
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const previewId = Number(typeof params.ver === "string" ? params.ver : 0);

  const all = listEmailMessages("rascunho");
  const tipo = typeof params.tipo === "string" ? params.tipo : "";
  const tipos = [...new Set(all.map((message) => message.type_label))].sort();
  const messages = all.filter(
    (message) =>
      (!tipo || message.type_label === tipo) &&
      (!q ||
      message.subject.toLowerCase().includes(q) ||
      message.type_label.toLowerCase().includes(q) ||
      (message.area_label ?? "").toLowerCase().includes(q)),
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Rascunhos de e-mail"
        subtitle={`${all.length} ${all.length === 1 ? "prévia salva" : "prévias salvas"} · revise, ajuste e envie quando estiver pronto.`}
      />

      {/* Com a prévia aberta, o aviso já aparece na caixa flutuante do modal. */}
      {ok && OK_MESSAGES[ok] && !(previewId > 0 && ok === "gerado") ? (
        <div className="alert-inline alert-inline-success">{OK_MESSAGES[ok]}</div>
      ) : null}

      {erro && ERROR_MESSAGES[erro] ? (
        <div className="alert-inline alert-inline-error">{ERROR_MESSAGES[erro]}</div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por assunto, tipo ou categoria…"
        activeCount={tipo ? 1 : 0}
        clearHref={PATH}
        right={<ColumnPicker />}
      >
        <FilterField label="Modelo" htmlFor="tipo">
          <select id="tipo" name="tipo" defaultValue={tipo} className={inputClass}>
            <option value="">Todos os modelos</option>
            {tipos.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-bold text-slate-900">Prévias aguardando envio</h2>
            <p className="text-xs text-slate-500">
              Clique no olho para abrir a prévia em modal e editar o texto gerado pela IA.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {messages.length} de {all.length}
          </span>
        </div>

        {messages.length ? (
          <EmailMessageTable messages={messages} mode="rascunho" />
        ) : (
          <EmptyState
            title={all.length ? "Nenhum rascunho para esta busca" : "Nenhum rascunho de e-mail"}
            description={
              all.length
                ? "Ajuste a busca para ver as outras prévias salvas."
                : "As prévias geradas em Novo e-mail ficam aqui até serem enviadas ou excluídas."
            }
          />
        )}
      </Card>

      {Number.isFinite(previewId) && previewId > 0 ? (
        <EmailPreviewModal
          id={previewId}
          closeHref={PATH}
          hideSaveDraft
          feedback={
            erro && ERROR_MESSAGES[erro]
              ? { kind: "erro", text: ERROR_MESSAGES[erro] }
              : ok && OK_MESSAGES[ok]
                ? { kind: "ok", text: OK_MESSAGES[ok] }
                : undefined
          }
        />
      ) : null}
    </div>
  );
}
