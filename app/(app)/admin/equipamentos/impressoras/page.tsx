import { requireAdmin } from "@/lib/auth";
import { listFormFields, listPrinters, printerFieldValues } from "@/lib/queries";
import { PrinterForm, PrintersPanel } from "@/components/printers-panel";
import { ModalForm } from "@/components/modal-form";
import { PageHeader, StatCard, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";

export default async function PrintersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const allPrinters = listPrinters();
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const statusFilter = typeof params.status === "string" ? params.status : "";
  const kindFilter = typeof params.tipo === "string" ? params.tipo : "";
  const printers = allPrinters.filter((printer) => {
    const matchesQ =
      !q ||
      [printer.name, printer.brand, printer.model, printer.location, printer.asset_tag]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesStatus =
      !statusFilter || String(printer.active) === statusFilter;
    const matchesKind = !kindFilter || printer.kind === kindFilter;
    return matchesQ && matchesStatus && matchesKind;
  });
  const fields = listFormFields(true, "impressora");
  const values = Object.fromEntries(
    printers.map((printer) => [printer.id, printerFieldValues(printer.id)]),
  );
  const active = allPrinters.filter((printer) => printer.active === 1).length;

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Impressoras"
        subtitle="Resumo do parque de impressoras, seguido do cadastro."
        action={
          <ModalForm
            label="Nova impressora"
            title="Nova impressora"
            description="Cadastre a impressora e o tipo de impressão para orientar o consumo de insumos."
            defaultOpen={params.modal === "novo"}
            variant="primary"
          >
            <PrinterForm fields={fields} values={{}} />
          </ModalForm>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total de impressoras"
          value={allPrinters.length}
          hint={`${active} ativas · ${allPrinters.length - active} inativas`}
          icon="impressao"
          tone="sky"
        />
        <StatCard
          label="A4 com toner"
          value={allPrinters.filter((printer) => printer.kind === "toner").length}
          hint="Impressoras laser"
          icon="equipamentos"
          tone="indigo"
        />
        <StatCard
          label="A4 com tinta"
          value={allPrinters.filter((printer) => printer.kind === "tinta").length}
          hint="Jato de tinta"
          icon="filas"
          tone="emerald"
        />
        <StatCard
          label="Térmicas"
          value={allPrinters.filter((printer) => printer.kind === "termica").length}
          hint="Etiqueta e ribbon"
          icon="relatorio"
          tone="slate"
        />
      </div>

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome, marca, modelo, patrimônio ou local…"
        activeCount={[statusFilter, kindFilter].filter(Boolean).length}
        clearHref="/admin/equipamentos/impressoras"
        right={
          <ColumnPicker
            columns={[
              { key: "impressora", label: "Impressora" },
              { key: "tipo", label: "Tipo" },
              { key: "local", label: "Local" },
              { key: "consumos", label: "Consumos" },
              { key: "situacao", label: "Situação" },
              { key: "acoes", label: "Ações" },
            ]}
            storageKey="impressoras"
          />
        }
      >
        <FilterField label="Situação" htmlFor="pr-status">
          <select id="pr-status" name="status" defaultValue={statusFilter} className={inputClass}>
            <option value="">Todas</option>
            <option value="1">Ativas</option>
            <option value="0">Inativas</option>
          </select>
        </FilterField>
        <FilterField label="Tipo de impressão" htmlFor="pr-tipo">
          <select id="pr-tipo" name="tipo" defaultValue={kindFilter} className={inputClass}>
            <option value="">Todos</option>
            <option value="toner">A4 · toner</option>
            <option value="tinta">A4 · tinta</option>
            <option value="termica">Térmica</option>
          </select>
        </FilterField>
      </ListToolbar>

      <PrintersPanel
        printers={printers}
        fields={fields}
        values={values}
        editingId={Number(params.editar ?? 0) || null}
        error={typeof params.erro === "string" ? params.erro : null}
        ok={typeof params.ok === "string" ? params.ok : null}
      />
    </div>
  );
}
