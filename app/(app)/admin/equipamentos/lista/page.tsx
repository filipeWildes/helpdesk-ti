import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { deleteEquipmentAction } from "@/lib/actions";
import { listEquipment, listSectors, listUsers } from "@/lib/queries";
import {
  Card,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
  inputClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { ConfirmAction } from "@/components/confirm-action";
import { EntityPhoto } from "@/components/images";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import {
  equipmentStatusLabel,
  equipmentTypeLabel,
  printerKindLabel,
  type EquipmentRow,
} from "@/lib/types";

const statusTones: Record<string, string> = {
  "Em uso": "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Livre: "bg-sky-50 text-sky-700 ring-sky-200",
  "Em manutenção": "bg-amber-50 text-amber-700 ring-amber-200",
  "Com defeito": "bg-rose-50 text-rose-700 ring-rose-200",
  Descartado: "bg-slate-100 text-slate-500 ring-slate-200",
  Ativa: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Inativa: "bg-slate-100 text-slate-500 ring-slate-200",
};

const sections = [
  {
    key: "computador",
    title: "Computadores",
    description: "Notebooks e desktops do parque.",
    href: "/admin/equipamentos/computadores",
    newLabel: "Novo computador",
    icon: "equipamentos" as const,
  },
  {
    key: "smartphone",
    title: "Smartphones",
    description: "Smartphones e tablets com linha e responsável.",
    href: "/admin/equipamentos/smartphones",
    newLabel: "Novo smartphone",
    icon: "celular" as const,
  },
  {
    key: "impressora",
    title: "Impressoras",
    description: "Parque de impressoras e insumos vinculados.",
    href: "/admin/equipamentos/impressoras",
    newLabel: "Nova impressora",
    icon: "impressao" as const,
  },
  {
    key: "outro",
    title: "Outros",
    description: "Rede, CFTV, energia, periféricos e demais itens.",
    href: "/admin/equipamentos/outros",
    newLabel: "Novo item",
    icon: "filas" as const,
  },
];

function statusFor(item: EquipmentRow): string {
  if (item.category === "impressora") {
    return item.status === "descartado" ? "Inativa" : "Ativa";
  }
  return equipmentStatusLabel(item.status);
}

function detailFor(item: EquipmentRow): string {
  return (
    [
      item.category === "impressora" && item.printer_kind
        ? printerKindLabel(item.printer_kind)
        : equipmentTypeLabel(item.type),
      [item.brand, item.model].filter(Boolean).join(" "),
      item.asset_tag ? `Patrimônio ${item.asset_tag}` : "",
      item.serial ? `Série ${item.serial}` : "",
      item.location,
    ]
      .filter(Boolean)
      .join(" · ") || "—"
  );
}

export default async function EquipmentListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const status = typeof params.status === "string" ? params.status : "";
  const owner = typeof params.responsavel === "string" ? params.responsavel : "";
  const sector = typeof params.setor === "string" ? params.setor : "";
  const type = typeof params.tipo === "string" ? params.tipo : "";
  // Atalho do painel: equipamentos que precisam de reparo (manutenção ou defeito).
  const onlyRepair = params.situacao === "reparo";
  const error = typeof params.erro === "string" ? params.erro : null;

  const allEquipments = listEquipment();
  const users = listUsers();
  const sectors = listSectors();
  const equipments = allEquipments.filter((item) => {
    const matchesQ =
      !q ||
      [item.name, item.brand, item.model, item.serial, item.asset_tag, item.location, item.user_name, item.sector_name]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q.toLowerCase()));
    const matchesStatus = !status || statusFor(item) === status;
    const matchesOwner = !owner || (owner === "sem" ? !item.user_id : item.user_id === Number(owner));
    const matchesSector = !sector || (sector === "sem" ? !item.sector_id : item.sector_id === Number(sector));
    const matchesType = !type || item.type === type;
    const matchesRepair =
      !onlyRepair || item.status === "manutencao" || item.status === "defeito";
    return matchesQ && matchesStatus && matchesOwner && matchesSector && matchesType && matchesRepair;
  });

  const activeFilters = [status, owner, sector, type].filter(Boolean).length;

  const columnOptions = [
    { key: "item", label: "Equipamento" },
    { key: "patrimonio", label: "Patrimônio" },
    { key: "tipo", label: "Tipo" },
    { key: "responsavel", label: "Responsável" },
    { key: "setor", label: "Setor" },
    { key: "situacao", label: "Situação" },
    { key: "acoes", label: "Ações" },
  ];

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Lista de equipamentos"
        subtitle="Inventário completo de computadores, smartphones, impressoras e outros itens."
      />

      {error === "em_uso" ? (
        <div className="alert-inline alert-inline-error">
          Este equipamento já está vinculado a chamados ou movimentações. Altere a situação para
          “Descartado” em vez de excluir.
        </div>
      ) : null}

      <ListToolbar
        q={q}
        placeholder="Buscar por nome, patrimônio, série, responsável…"
        activeCount={activeFilters}
        clearHref="/admin/equipamentos/lista"
        right={<ColumnPicker columns={columnOptions} storageKey="equipamentos-geral" />}
      >
        <FilterField label="Situação" htmlFor="f-status">
          <select id="f-status" name="status" defaultValue={status} className={inputClass}>
            <option value="">Todas</option>
            {["Em uso", "Livre", "Em manutenção", "Com defeito", "Descartado", "Ativa", "Inativa"].map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Responsável" htmlFor="f-responsavel">
          <select id="f-responsavel" name="responsavel" defaultValue={owner} className={inputClass}>
            <option value="">Todos</option>
            <option value="sem">Sem responsável</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>{user.name}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Setor" htmlFor="f-setor">
          <select id="f-setor" name="setor" defaultValue={sector} className={inputClass}>
            <option value="">Todos</option>
            <option value="sem">Sem setor</option>
            {sectors.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Tipo" htmlFor="f-tipo">
          <select id="f-tipo" name="tipo" defaultValue={type} className={inputClass}>
            <option value="">Todos</option>
            {[...new Set(allEquipments.map((item) => item.type))].sort().map((value) => (
              <option key={value} value={value}>{equipmentTypeLabel(value)}</option>
            ))}
          </select>
        </FilterField>
      </ListToolbar>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
        {sections.map((section) => {
          const rows = equipments.filter(
            (item) =>
              (section.key === "impressora" && item.category === "impressora") ||
              (section.key !== "impressora" && item.category === section.key),
          );
          return (
            <Card key={section.key} className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-100 text-indigo-700">
                    <Icon name={section.icon} className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h2 className="font-semibold text-slate-900">{section.title}</h2>
                    <p className="text-xs text-slate-500">{section.description} · {rows.length} itens</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`${section.href}?modal=novo`} className={buttonPrimary}>
                    <Icon name="novo" className="h-4 w-4" />
                    {section.newLabel}
                  </Link>
                  <Link href={section.href} className={buttonSecondary}>
                    Abrir lista
                  </Link>
                </div>
              </div>

              {rows.length ? (
                <div className="table-scroll overflow-x-auto">
                  <table data-columns-table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead>
                      <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th data-column="item" className="px-5 py-3">Equipamento</th>
                        <th data-column="patrimonio" className="px-3 py-3">Patrimônio</th>
                        <th data-column="tipo" className="px-3 py-3">Tipo</th>
                        <th data-column="responsavel" className="px-3 py-3">Responsável</th>
                        <th data-column="setor" className="px-3 py-3">Setor</th>
                        <th data-column="situacao" className="px-3 py-3">Situação</th>
                        <th data-column="acoes" className="px-5 py-3">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((item) => {
                        const isPrinter = item.category === "impressora";
                        const href = isPrinter ? `/admin/equipamentos/impressoras?editar=${item.id}` : `${section.href}?editar=${item.id}`;
                        return (
                          <tr key={item.id} className="align-top hover:bg-slate-50">
                            <td data-column="item" className="px-5 py-3">
                              <div className="flex items-start gap-3">
                                <EntityPhoto path={item.photo_path} alt={item.name} size="md" />
                                <div className="min-w-0">
                                  <p className="font-medium text-slate-800">{item.name}</p>
                                  <p className="text-xs text-slate-500">{detailFor(item)}</p>
                                </div>
                              </div>
                            </td>
                            <td data-column="patrimonio" className="px-3 py-3 font-mono text-xs text-slate-600">{item.asset_tag || "—"}</td>
                            <td data-column="tipo" className="px-3 py-3 text-slate-600">{equipmentTypeLabel(item.type)}</td>
                            <td data-column="responsavel" className="px-3 py-3 text-slate-600">{item.user_name ?? "—"}</td>
                            <td data-column="setor" className="px-3 py-3 text-slate-600">{item.sector_name ?? "—"}</td>
                            <td data-column="situacao" className="px-3 py-3">
                              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${statusTones[statusFor(item)] ?? statusTones.Descartado}`}>
                                {statusFor(item)}
                              </span>
                            </td>
                            <td data-column="acoes" className="px-5 py-3">
                              <div className="flex flex-col items-start gap-2">
                                <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500">
                                  <Icon name="editar" className="h-3.5 w-3.5" />
                                  Editar
                                </Link>
                                <ConfirmAction
                                  action={deleteEquipmentAction}
                                  fields={{ equipment_id: item.id, return_to: "lista" }}
                                  title="Excluir equipamento"
                                  description={item.name}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="px-6 py-8 text-center text-sm text-slate-500">
                  Nenhum item nesta categoria com os filtros atuais.
                </div>
              )}

            </Card>
          );
        })}
      </div>
    </div>
  );
}
