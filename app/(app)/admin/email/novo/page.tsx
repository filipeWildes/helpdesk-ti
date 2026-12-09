import { previewEmailAction } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { listEmailSupplyCatalog, listEmailTypeRecipients, listEmailTypes } from "@/lib/email";
import { supplyCategoryLabel, supplyUnitLabel, type PrintSupplyRow } from "@/lib/types";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { Icon } from "@/components/icons";
import { ModalForm } from "@/components/modal-form";
import { EmailRequestForm } from "@/components/email/request-form";

/**
 * Aba Novo e-mail no padrão de Filas e SLA: o quadro ocupa a altura disponível da
 * tela e lista os modelos. O e-mail é criado ao clicar no item da lista; o
 * formulário abre em modal, sem botão de criação no cabeçalho do quadro.
 */
export default async function NewEmailPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const erro = typeof params.erro === "string" ? params.erro : "";

  const types = listEmailTypes();
  const catalog = listEmailSupplyCatalog();
  const areas = catalog.map((area) => ({
    slug: area.slug,
    label: area.label,
    supplies: area.supplies.map((supply: PrintSupplyRow) => ({
      id: supply.id,
      name: supply.name,
      model: supply.model ?? "",
      categoryLabel: supplyCategoryLabel(supply.category),
      unitLabel: supplyUnitLabel(supply.unit),
      stock: supply.stock,
      minStock: supply.min_stock,
    })),
  }));

  const rows = types.map((type) => {
    const recipients = listEmailTypeRecipients(type.id);
    return {
      type,
      to: recipients.filter((recipient) => recipient.kind !== "cc").length,
      cc: recipients.filter((recipient) => recipient.kind === "cc").length,
    };
  });

  const requestForm = (defaultType?: string) => (
    <EmailRequestForm
      action={previewEmailAction}
      types={types.map((type) => ({
        slug: type.slug,
        label: type.label,
        description: type.description,
      }))}
      areas={areas}
      defaultType={defaultType}
    />
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Novo e-mail"
        subtitle="Escolha o modelo, monte a requisição com os insumos do estoque e gere a prévia com IA antes de enviar."
      />

      {erro === "tipo" ? (
        <div className="alert-inline alert-inline-error">
          O modelo de e-mail ou a categoria não foi encontrado. Atualize a página e tente novamente.
        </div>
      ) : null}
      {erro === "itens" ? (
        <div className="alert-inline alert-inline-error">
          Selecione ao menos um insumo e informe uma quantidade maior que zero.
        </div>
      ) : null}

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Modelos de e-mail</h2>
            <p className="text-xs text-slate-500">
              Clique em um item da lista para criar o e-mail com aquele modelo.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {rows.length} {rows.length === 1 ? "modelo disponível" : "modelos disponíveis"}
          </span>
        </div>

        {rows.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">
                    Nº
                  </th>
                  <th data-column="tipo" className="px-5 py-3">
                    Modelo
                  </th>
                  <th data-column="descricao" className="px-3 py-3">
                    Descrição
                  </th>
                  <th data-column="modelo" className="px-3 py-3">
                    Modelo de assunto
                  </th>
                  <th data-column="destinatarios" data-sort="none" className="px-3 py-3 text-center">
                    Para / Cc
                  </th>
                  <th data-column="acoes" data-sort="none" className="px-5 py-3">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ type, to, cc }) => (
                  <tr key={type.id} className="align-middle hover:bg-slate-50">
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-2 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="tipo" className="px-5 py-2">
                      <span className="flex items-center gap-2 font-medium text-slate-800">
                        <Icon name="email" className="h-4 w-4 text-indigo-500" />
                        {type.label}
                      </span>
                    </td>
                    <td data-column="descricao" className="max-w-[24rem] px-3 py-2 text-xs text-slate-600">
                      <span className="line-clamp-2">{type.description || "Sem descrição"}</span>
                    </td>
                    <td data-column="modelo" className="max-w-[20rem] px-3 py-2 text-xs text-slate-600">
                      <span className="block truncate" title={type.subject_template}>
                        {type.subject_template || "—"}
                      </span>
                    </td>
                    <td data-column="destinatarios" className="px-3 py-2 text-center">
                      <span className="inline-flex h-7 min-w-20 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-slate-50 px-2 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                        {to}
                        {cc ? <span className="font-normal text-slate-500">/ {cc}</span> : null}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-2">
                      <div className="flex flex-row flex-nowrap items-center gap-1.5">
                        <ModalForm
                          label="Novo"
                          title={`Novo e-mail · ${type.label}`}
                          description="Marque os insumos (de qualquer categoria), o prazo e os anexos."
                          icon="email"
                          variant="primary"
                          size="lg"
                          keepOpenOnSubmit
                        >
                          {requestForm(type.slug)}
                        </ModalForm>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Nenhum modelo de e-mail ativo"
            description="Cadastre um modelo em Administração → Configurações → E-mail para começar a enviar."
          />
        )}
      </Card>

      <p className="mt-4 text-xs text-slate-500">
        Cada prévia gerada fica em <span className="font-medium">Rascunhos</span> até o envio ou a
        exclusão.
      </p>

    </div>
  );
}
