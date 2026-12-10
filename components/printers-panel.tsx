import {
  createPrinterAction,
  deletePrinterAction,
  updatePrinterAction,
} from "@/lib/actions";
import { Card, ListHeader, buttonPrimary, inputClass, labelClass } from "./ui";
import { PhotoField } from "./photo-field";
import { EntityPhoto } from "./images";
import { BrandLogo } from "./brand-logo";
import { Icon } from "./icons";
import { ModalCancel, ModalForm } from "./modal-form";
import { ConfirmAction } from "./confirm-action";
import {
  EQUIPMENT_STATUSES,
  PRINTER_KINDS,
  equipmentStatusLabel,
  formatDateTime,
  printerKindLabel,
  type BranchRow,
  type FormFieldRow,
  type PrinterRow,
} from "@/lib/types";

const STATUS_STYLES: Record<string, string> = {
  em_uso: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  livre: "bg-sky-50 text-sky-700 ring-sky-200",
  manutencao: "bg-amber-50 text-amber-700 ring-amber-200",
  defeito: "bg-rose-50 text-rose-700 ring-rose-200",
  descartado: "bg-slate-100 text-slate-500 ring-slate-200",
};

const ERROR_MESSAGES: Record<string, string> = {
  dados: "Informe o nome da impressora com pelo menos 2 caracteres e um tipo válido.",
  campos: "Preencha os campos obrigatórios do formulário de impressoras.",
  duplicado: "Já existe uma impressora com esse nome.",
  em_uso:
    "Esta impressora já está vinculada a chamados ou movimentações. Altere a situação para “Descartado” em vez de excluir.",
  permissao:
    "Esta impressora pertence a uma filial que não está sob sua responsabilidade.",
};

function PrinterFields({
  printer,
  fields,
  values,
  branches,
}: {
  printer?: PrinterRow;
  fields: FormFieldRow[];
  values: Record<number, string>;
  branches: BranchRow[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <PhotoField
        id={`printer-photo-${printer?.id ?? "nova"}`}
        currentPath={printer?.photo_path}
        alt={printer?.name ?? "Foto da impressora"}
        label="Foto da impressora"
      />
      <div>
        <label className={labelClass} htmlFor={`printer-branch-${printer?.id ?? "nova"}`}>
          Filial
        </label>
        <select
          id={`printer-branch-${printer?.id ?? "nova"}`}
          name="branch_id"
          defaultValue={printer?.branch_id ? String(printer.branch_id) : ""}
          className={inputClass}
        >
          <option value="">Não informada</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.city_name} · {branch.name}
            </option>
          ))}
        </select>
      </div>
      {fields
        .filter((field) => field.visible === 1)
        .map((field) => {
          const id = `printer-field-${field.id}${printer ? `-${printer.id}` : "-novo"}`;
          const required = field.required === 1;
          const custom = values[field.id] ?? "";

          // Situação da impressora: as mesmas categorias dos demais equipamentos.
          if (field.field_key === "active") {
            return (
              <div key={field.id}>
                <label className={labelClass} htmlFor={id}>
                  Situação
                </label>
                <select
                  id={id}
                  name="status"
                  defaultValue={printer?.status ?? "em_uso"}
                  className={inputClass}
                >
                  {EQUIPMENT_STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          return (
            <div key={field.id} className={field.width === "full" ? "sm:col-span-2" : ""}>
              <label className={labelClass} htmlFor={id}>
                {field.label}
                {required ? <span className="text-rose-600"> *</span> : null}
              </label>

              {field.field_key === "printer_kind" || field.field_key === "kind" ? (
                <select
                  id={id}
                  name="printer_kind"
                  defaultValue={printer?.kind ?? "toner"}
                  className={inputClass}
                >
                  {PRINTER_KINDS.map((kind) => (
                    <option key={kind.value} value={kind.value}>
                      {kind.label}
                    </option>
                  ))}
                </select>
              ) : field.field_key === "notes" ? (
                <textarea
                  id={id}
                  name="notes"
                  rows={2}
                  defaultValue={printer?.notes}
                  className={`${inputClass} resize-y`}
                />
              ) : field.system === 1 ? (
                <input
                  id={id}
                  name={field.field_key}
                  defaultValue={
                    (printer?.[field.field_key as keyof PrinterRow] as string | undefined) ?? ""
                  }
                  required={required}
                  placeholder={field.placeholder || undefined}
                  className={inputClass}
                />
              ) : field.field_type === "textarea" ? (
                <textarea
                  id={id}
                  name={field.field_key}
                  rows={3}
                  defaultValue={custom}
                  required={required}
                  placeholder={field.placeholder || undefined}
                  className={`${inputClass} resize-y`}
                />
              ) : field.field_type === "select" ? (
                <select
                  id={id}
                  name={field.field_key}
                  defaultValue={custom}
                  required={required}
                  className={inputClass}
                >
                  <option value="">Selecione</option>
                  {field.options
                    .split("\n")
                    .map((option) => option.trim())
                    .filter(Boolean)
                    .map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                </select>
              ) : (
                <input
                  id={id}
                  name={field.field_key}
                  type={
                    field.field_type === "number"
                      ? "number"
                      : field.field_type === "date"
                        ? "date"
                        : "text"
                  }
                  defaultValue={custom}
                  required={required}
                  placeholder={field.placeholder || undefined}
                  className={inputClass}
                />
              )}
            </div>
          );
        })}
    </div>
  );
}

export function PrinterForm({
  printer,
  fields,
  values,
  branches,
}: {
  printer?: PrinterRow;
  fields: FormFieldRow[];
  values: Record<number, string>;
  branches: BranchRow[];
}) {
  return (
    <form action={printer ? updatePrinterAction : createPrinterAction} className="space-y-3">
      {printer ? <input type="hidden" name="printer_id" value={printer.id} /> : null}
      <PrinterFields printer={printer} fields={fields} values={values} branches={branches} />
      <div className="flex justify-end gap-2 pt-1">
        <ModalCancel />
        <button type="submit" className={buttonPrimary}>
          <Icon name="check" className="h-4 w-4" />
          {printer ? "Salvar alterações" : "Cadastrar impressora"}
        </button>
      </div>
    </form>
  );
}

/** Cadastro das impressoras (equipamentos da categoria impressora), com formulários em modal. */
export function PrintersPanel({
  printers,
  fields,
  values,
  branches,
  editingId,
  error,
  ok,
}: {
  printers: PrinterRow[];
  fields: FormFieldRow[];
  values: Record<number, Record<number, string>>;
  branches: BranchRow[];
  editingId: number | null;
  error: string | null;
  ok: string | null;
}) {
  const editing = editingId ? printers.find((printer) => printer.id === editingId) : undefined;

  return (
    <>
      {error ? (
        <div className="alert-inline alert-inline-error">
          {ERROR_MESSAGES[error] ?? "Não foi possível concluir a operação."}
        </div>
      ) : null}
      {ok ? (
        <div className="alert-inline alert-inline-success">
          {ok === "excluido" ? "Impressora excluída." : "Impressora salva."}
        </div>
      ) : null}

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Parque de impressoras"
          hint="Consumos, última movimentação e situação de cada equipamento."
          count={`${printers.length} ${printers.length === 1 ? "impressora" : "impressoras"}`}
        />
        {printers.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="imagem" data-sort="none" className="px-3 py-3">Imagem</th>
                  <th data-column="impressora" className="px-5 py-3">Impressora</th>
                  <th data-column="marca" className="w-24 px-3 py-3 text-center">
                    Marca
                  </th>
                  <th data-column="modelo" className="px-3 py-3">Modelo</th>
                  <th data-column="patrimonio" className="px-3 py-3">Patrimônio</th>
                  <th data-column="tipo" className="px-3 py-3">Tipo</th>
                  <th data-column="local" className="px-3 py-3">Local</th>
                  <th data-column="filial" className="px-3 py-3">Filial</th>
                  <th data-column="observacao" className="px-3 py-3">Observação</th>
                  <th data-column="consumos" className="px-3 py-3">Consumos</th>
                  <th data-column="ultima" className="px-3 py-3">Última movimentação</th>
                  <th data-column="situacao" className="px-3 py-3">Situação</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {printers.map((printer) => (
                  <tr
                    key={printer.id}
                    data-edit-row
                    className="cursor-pointer align-middle hover:bg-slate-50"
                  >
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="imagem" className="px-3 py-3">
                      <EntityPhoto path={printer.photo_path} alt={printer.name} size="md" />
                    </td>
                    <td data-column="impressora" className="px-5 py-3">
                      <p className="min-w-0 truncate font-medium text-slate-800">{printer.name}</p>
                    </td>
                    <td
                      data-column="marca"
                      data-sort-value={printer.brand}
                      className="px-[4.5px] py-3 text-center text-slate-600"
                    >
                      <BrandLogo brand={printer.brand} />
                    </td>
                    <td data-column="modelo" className="px-3 py-3 text-slate-600">
                      {printer.model || "—"}
                    </td>
                    <td data-column="patrimonio" className="px-3 py-3 font-mono text-xs text-slate-600">
                      {printer.asset_tag || "—"}
                    </td>
                    <td data-column="tipo" className="px-3 py-3 text-slate-600">
                      {printerKindLabel(printer.kind)}
                    </td>
                    <td data-column="local" className="px-3 py-3 text-slate-600">{printer.location || "—"}</td>
                    <td data-column="filial" className="px-3 py-3 text-slate-600">{printer.branch_name ?? "—"}</td>
                    <td data-column="observacao" className="max-w-[16rem] px-3 py-3 text-xs text-slate-600">
                      {printer.notes ? (
                        <span className="block truncate" title={printer.notes}>
                          {printer.notes}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td data-column="consumos" className="px-3 py-3 text-center">
                      <span className="inline-flex h-8 min-w-20 items-center justify-center whitespace-nowrap rounded-lg bg-slate-50 px-3 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                        {printer.movements_count}
                      </span>
                    </td>
                    <td data-column="ultima" className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">
                      {printer.last_movement_at ? (
                        formatDateTime(printer.last_movement_at)
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td data-column="situacao" className="px-3 py-3 text-center">
                      <span
                        className={`inline-flex h-7 min-w-24 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                          STATUS_STYLES[printer.status] ?? STATUS_STYLES.descartado
                        }`}
                      >
                        {equipmentStatusLabel(printer.status)}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-row flex-nowrap items-center gap-1.5">
                        <ModalForm
                          label="Editar"
                          title="Editar impressora"
                          description={printer.name}
                          icon="editar"
                          variant="link"
                          iconOnly
                          triggerAttrs={{ "data-edit-trigger": "" }}
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <PrinterForm
                            printer={printer}
                            fields={fields}
                            values={values[printer.id] ?? {}}
                            branches={branches}
                          />
                        </ModalForm>
                        <ConfirmAction
                          action={deletePrinterAction}
                          fields={{ printer_id: printer.id }}
                          title="Excluir impressora"
                          description={printer.name}
                          warning="Impressoras vinculadas a chamados ou movimentações não podem ser excluídas. Nesse caso, mude a situação para “Descartado”."
                          iconOnly
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-700">Nenhuma impressora cadastrada</p>
            <p className="mt-1 text-sm text-slate-500">
              Use o botão <span className="font-medium">+ Novo</span> para cadastrar a primeira.
            </p>
          </div>
        )}
      </Card>

      {editing ? (
        <ModalForm
          label="Editar impressora"
          title="Editar impressora"
          description={editing.name}
          defaultOpen
          hideTrigger
        >
          <PrinterForm
            printer={editing}
            fields={fields}
            values={values[editing.id] ?? {}}
            branches={branches}
          />
        </ModalForm>
      ) : null}
    </>
  );
}
