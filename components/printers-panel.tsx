import {
  createPrinterAction,
  deletePrinterAction,
  updatePrinterAction,
} from "@/lib/actions";
import { Card, buttonPrimary, inputClass, labelClass } from "./ui";
import { PhotoField } from "./photo-field";
import { EntityPhoto } from "./images";
import { Icon } from "./icons";
import { ModalForm } from "./modal-form";
import { ConfirmAction } from "./confirm-action";
import {
  PRINTER_KINDS,
  formatDateTime,
  printerKindLabel,
  type FormFieldRow,
  type PrinterRow,
} from "@/lib/types";

const ERROR_MESSAGES: Record<string, string> = {
  dados: "Informe o nome da impressora com pelo menos 2 caracteres e um tipo válido.",
  campos: "Preencha os campos obrigatórios do formulário de impressoras.",
  duplicado: "Já existe uma impressora com esse nome.",
  em_uso:
    "Esta impressora já está vinculada a chamados ou movimentações. Desmarque “Impressora ativa” em vez de excluir.",
};

function PrinterFields({
  printer,
  fields,
  values,
}: {
  printer?: PrinterRow;
  fields: FormFieldRow[];
  values: Record<number, string>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <PhotoField
        id={`printer-photo-${printer?.id ?? "nova"}`}
        currentPath={printer?.photo_path}
        alt={printer?.name ?? "Foto da impressora"}
        label="Foto da impressora"
      />
      {fields
        .filter((field) => field.visible === 1)
        .map((field) => {
          const id = `printer-field-${field.id}${printer ? `-${printer.id}` : "-novo"}`;
          const required = field.required === 1;
          const custom = values[field.id] ?? "";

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
              ) : field.field_key === "active" ? (
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={printer ? printer.active === 1 : true}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Impressora ativa
                </label>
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
}: {
  printer?: PrinterRow;
  fields: FormFieldRow[];
  values: Record<number, string>;
}) {
  return (
    <form action={printer ? updatePrinterAction : createPrinterAction} className="space-y-3">
      {printer ? <input type="hidden" name="printer_id" value={printer.id} /> : null}
      <PrinterFields printer={printer} fields={fields} values={values} />
      <div className="flex justify-end pt-1">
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
  editingId,
  error,
  ok,
}: {
  printers: PrinterRow[];
  fields: FormFieldRow[];
  values: Record<number, Record<number, string>>;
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
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold text-slate-900">Parque de impressoras</h2>
          <p className="text-xs text-slate-500">
            {printers.filter((printer) => printer.active === 1).length} ativas de{" "}
            {printers.length} cadastradas.
          </p>
        </div>
        {printers.length ? (
          <div className="table-scroll table-fill overflow-x-auto">
            <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="impressora" className="px-5 py-3">Impressora</th>
                  <th data-column="tipo" className="px-3 py-3">Tipo</th>
                  <th data-column="local" className="px-3 py-3">Local</th>
                  <th data-column="consumos" className="px-3 py-3">Consumos</th>
                  <th data-column="situacao" className="px-3 py-3">Situação</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {printers.map((printer) => (
                  <tr key={printer.id} className="align-top hover:bg-slate-50">
                    <td data-column="impressora" className="px-5 py-3">
                      <div className="flex items-start gap-3">
                        <EntityPhoto path={printer.photo_path} alt={printer.name} size="md" />
                        <div className="min-w-0">
                      <p className="font-medium text-slate-800">{printer.name}</p>
                      <p className="text-xs text-slate-500">
                        {[printer.brand, printer.model].filter(Boolean).join(" ") || "—"}
                        {printer.asset_tag ? ` · Patrimônio ${printer.asset_tag}` : ""}
                      </p>
                      {printer.notes ? (
                        <p className="text-[11px] text-slate-400">{printer.notes}</p>
                      ) : null}
                        </div>
                      </div>
                    </td>
                    <td data-column="tipo" className="px-3 py-3 text-slate-600">
                      {printerKindLabel(printer.kind)}
                    </td>
                    <td data-column="local" className="px-3 py-3 text-slate-600">{printer.location || "—"}</td>
                    <td data-column="consumos" className="px-3 py-3 text-slate-600">
                      {printer.movements_count}
                      <span className="block text-[11px] text-slate-400">
                        {printer.last_movement_at
                          ? `último em ${formatDateTime(printer.last_movement_at)}`
                          : "sem movimentações"}
                      </span>
                    </td>
                    <td data-column="situacao" className="px-3 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                          printer.active
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-slate-100 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {printer.active ? "Ativa" : "Inativa"}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-col items-start gap-2">
                        <ModalForm
                          label="Editar"
                          title="Editar impressora"
                          description={printer.name}
                          icon="editar"
                          variant="link"
                        >
                          <PrinterForm
                            printer={printer}
                            fields={fields}
                            values={values[printer.id] ?? {}}
                          />
                        </ModalForm>
                        <ConfirmAction
                          action={deletePrinterAction}
                          fields={{ printer_id: printer.id }}
                          title="Excluir impressora"
                          description={printer.name}
                          warning="Impressoras vinculadas a chamados ou movimentações não podem ser excluídas. Nesse caso, desative a impressora."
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
              Use o botão <span className="font-medium">Nova impressora</span> para cadastrar a
              primeira.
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
          <PrinterForm printer={editing} fields={fields} values={values[editing.id] ?? {}} />
        </ModalForm>
      ) : null}
    </>
  );
}
