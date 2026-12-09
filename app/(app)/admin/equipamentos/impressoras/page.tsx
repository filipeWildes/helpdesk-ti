import { requireStaff } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { listBranches, listFormFields, listPrinters, printerFieldValues } from "@/lib/queries";
import { PrinterForm, PrintersPanel } from "@/components/printers-panel";
import { ModalForm } from "@/components/modal-form";
import { PageHeader, inputClass } from "@/components/ui";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import { SectionPanel, equipmentSectionItems } from "@/components/section-panel";
import { EQUIPMENT_STATUSES } from "@/lib/types";

export default async function PrintersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  // Técnico: só as impressoras das filiais pelas quais responde.
  const scope = branchScope(user);
  const options = scope ? { branchIds: scope } : undefined;
  const allPrinters = listPrinters(options);
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const statusFilter = typeof params.status === "string" ? params.status : "";
  const kindFilter = typeof params.tipo === "string" ? params.tipo : "";
  const printers = allPrinters.filter((printer) => {
    const matchesQ =
      !q ||
      [printer.name, printer.brand, printer.model, printer.location, printer.asset_tag]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesStatus = !statusFilter || printer.status === statusFilter;
    const matchesKind = !kindFilter || printer.kind === kindFilter;
    return matchesQ && matchesStatus && matchesKind;
  });
  const fields = listFormFields(true, "impressora");
  const branches = scope
    ? listBranches().filter((branch) => scope.includes(branch.id))
    : listBranches();
  const values = Object.fromEntries(
    printers.map((printer) => [printer.id, printerFieldValues(printer.id)]),
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Impressoras"
        subtitle="Cadastro do parque de impressoras, com filtros por situação e tipo."
      />

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome, marca, modelo, patrimônio ou local…"
        activeCount={[statusFilter, kindFilter].filter(Boolean).length}
        clearHref="/admin/equipamentos/impressoras"
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "imagem", label: "Imagem" },
              { key: "impressora", label: "Impressora" },
              { key: "marca", label: "Marca" },
              { key: "modelo", label: "Modelo" },
              { key: "patrimonio", label: "Patrimônio" },
              { key: "tipo", label: "Tipo" },
              { key: "local", label: "Local" },
              { key: "filial", label: "Filial" },
              { key: "observacao", label: "Observação" },
              { key: "consumos", label: "Consumos" },
              { key: "ultima", label: "Última movimentação" },
              { key: "situacao", label: "Situação" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Situação" htmlFor="pr-status">
          <select id="pr-status" name="status" defaultValue={statusFilter} className={inputClass}>
            <option value="">Todas</option>
            {EQUIPMENT_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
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

      <SectionPanel
        active="/admin/equipamentos/impressoras"
        items={equipmentSectionItems}
        variant="tabs"
        rightDivider
        right={
          <ModalForm
            label="Novo"
            title="Nova impressora"
            description="Cadastre a impressora e o tipo de impressão para orientar o consumo de insumos."
            defaultOpen={params.modal === "novo"}
            variant="primary"
          >
            <PrinterForm fields={fields} values={{}} branches={branches} />
          </ModalForm>
        }
      />

      <PrintersPanel
        printers={printers}
        fields={fields}
        values={values}
        branches={branches}
        editingId={Number(params.editar ?? 0) || null}
        error={typeof params.erro === "string" ? params.erro : null}
        ok={typeof params.ok === "string" ? params.ok : null}
      />
    </div>
  );
}
