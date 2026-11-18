export type Role = "admin" | "agente" | "solicitante";

export type TicketStatus =
  | "aberto"
  | "em_andamento"
  | "aguardando"
  | "resolvido"
  | "fechado"
  | "cancelado";

export type DashboardMode = "resumo" | "dashboard" | "ambos";

/** Item configurável do formulário de chamado (canal ou prioridade). */
export interface FormOption {
  id: number;
  kind: "canal" | "prioridade";
  slug: string;
  name: string;
  factor: number;
  created_at: string;
}

export const OPTION_LABELS: Record<FormOption["kind"], string> = {
  canal: "Canal",
  prioridade: "Prioridade",
};

export interface SectorRow {
  id: number;
  name: string;
  notes: string;
  created_at: string;
  users_count: number;
}

export type EquipmentCategory = "computador" | "smartphone" | "outro";
export type EquipmentRowCategory = EquipmentCategory | "impressora";

export interface EquipmentRow {
  id: number;
  name: string;
  category: EquipmentRowCategory;
  printer_kind: "" | "toner" | "tinta" | "termica";
  asset_tag: string;
  type: string;
  brand: string;
  model: string;
  serial: string;
  location: string;
  user_id: number | null;
  sector_id: number | null;
  status: string;
  processor: string;
  cpu_frequency: string;
  generation: string;
  ram: string;
  ram_type: string;
  storage_type: string;
  storage_gb: string;
  phone_number: string;
  contact_email: string;
  imei1: string;
  imei2: string;
  notes: string;
  created_at: string;
  user_name: string | null;
  sector_name: string | null;
  photo_path: string;
}

export const EQUIPMENT_CATEGORIES: Array<{
  value: EquipmentCategory;
  label: string;
  plural: string;
  path: string;
}> = [
  {
    value: "computador",
    label: "Computador",
    plural: "Computadores",
    path: "/admin/equipamentos/computadores",
  },
  {
    value: "smartphone",
    label: "Smartphone/tablet",
    plural: "Smartphones",
    path: "/admin/equipamentos/smartphones",
  },
  {
    value: "outro",
    label: "Outro",
    plural: "Outros",
    path: "/admin/equipamentos/outros",
  },
];

export function equipmentCategoryMeta(value: string) {
  return EQUIPMENT_CATEGORIES.find((category) => category.value === value);
}

export const EQUIPMENT_TYPES: Array<{ value: string; label: string }> = [
  { value: "notebook", label: "Notebook" },
  { value: "desktop", label: "Desktop" },
  { value: "monitor", label: "Monitor" },
  { value: "impressora", label: "Impressora" },
  { value: "celular", label: "Celular" },
  { value: "servidor", label: "Servidor" },
  { value: "periferico", label: "Periférico" },
  { value: "outro", label: "Outro" },
];

/** Tipos disponíveis para itens cadastrados em Outros. */
export const OTHER_EQUIPMENT_TYPES: Array<{ value: string; label: string }> = [
  { value: "componentes", label: "Componentes" },
  { value: "equipamento_apoio", label: "Equipamento de apoio" },
  { value: "cftv_seguranca", label: "CFTV e Segurança" },
  { value: "energia", label: "Energia" },
  { value: "armazenamento", label: "Armazenamento" },
  { value: "rede", label: "Rede" },
  { value: "monitores", label: "Monitores" },
  { value: "perifericos", label: "Periféricos" },
];

export const EQUIPMENT_STATUSES: Array<{ value: string; label: string }> = [
  { value: "em_uso", label: "Em uso" },
  { value: "livre", label: "Livre" },
  { value: "manutencao", label: "Em manutenção" },
  { value: "defeito", label: "Com defeito" },
  { value: "descartado", label: "Descartado" },
];

export function equipmentTypeLabel(value: string): string {
  return (
    EQUIPMENT_TYPES.find((type) => type.value === value) ??
    OTHER_EQUIPMENT_TYPES.find((type) => type.value === value)
  )?.label ?? value;
}

export function equipmentStatusLabel(value: string): string {
  return EQUIPMENT_STATUSES.find((status) => status.value === value)?.label ?? value;
}

export type FormFieldType = "text" | "textarea" | "select" | "number" | "date";

export const FORM_FIELD_TYPES: Array<{ value: FormFieldType; label: string }> = [
  { value: "text", label: "Texto curto" },
  { value: "textarea", label: "Texto longo" },
  { value: "select", label: "Lista de opções" },
  { value: "number", label: "Número" },
  { value: "date", label: "Data" },
];

/**
 * Campo do formulário de abertura de chamado, na ordem definida pelo administrador.
 * `options` é derivado de `form_field_options` (uma opção por linha) e não é gravado
 * na tabela de campos.
 */
export interface FormFieldRow {
  id: number;
  scope: FormScope;
  field_key: string;
  label: string;
  field_type: FormFieldType;
  placeholder: string;
  options: string;
  required: number;
  width: "full" | "half";
  position: number;
  visible: number;
  system: number;
  created_at: string;
}

export interface TicketFieldValue {
  label: string;
  value: string;
}

export interface DashboardWidgetPref {
  key: string;
  visible: boolean;
}

export interface TeamRow {
  id: number;
  name: string;
  description: string;
  response_minutes: number;
  resolution_minutes: number;
  created_at: string;
}

export interface UserRow {
  id: number;
  name: string;
  login: string;
  email: string;
  sector_id: number | null;
  sector_name: string | null;
  role: Role;
  is_primary: number;
  team_id: number | null;
  photo_path: string;
  dashboard_mode: DashboardMode;
  active: number;
  created_at: string;
}

export interface TicketRow {
  id: number;
  subject: string;
  description: string;
  status: TicketStatus;
  priority: string;
  channel: string;
  requester_id: number;
  assignee_id: number | null;
  team_id: number | null;
  category_id: number | null;
  equipment_id: number | null;
  sector_id: number | null;
  created_at: string;
  updated_at: string;
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  due_response_at: string | null;
  due_resolution_at: string | null;
}

export interface TicketListItem extends TicketRow {
  requester_name: string;
  assignee_name: string | null;
  team_name: string | null;
  category_name: string | null;
  equipment_name: string | null;
  equipment_asset_tag: string | null;
  sector_name: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  /** Preenchido pela listagem para indicar se este usuário já abriu o chamado. */
  viewed?: boolean;
}

export interface TicketDetail extends TicketListItem {
  requester_email: string;
}

export interface MessageRow {
  id: number;
  ticket_id: number;
  author_id: number;
  body: string;
  internal: number;
  created_at: string;
  author_name: string;
  author_role: Role;
}

export interface EventRow {
  id: number;
  ticket_id: number;
  actor_id: number | null;
  kind: string;
  detail: string;
  created_at: string;
  actor_name: string | null;
}

export const STATUS_LABELS: Record<TicketStatus, string> = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  aguardando: "Aguardando solicitante",
  resolvido: "Resolvido",
  fechado: "Fechado",
  cancelado: "Cancelado",
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrador",
  agente: "Técnico",
  solicitante: "Solicitante",
};

export const OPEN_STATUSES: TicketStatus[] = ["aberto", "em_andamento", "aguardando"];

export function ticketCode(id: number): string {
  return `HD-${String(id).padStart(4, "0")}`;
}

export function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

export function formatRelative(value: string | null): string {
  if (!value) return "—";
  const diffMs = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  return `há ${days} d`;
}

/* ------------------------------------------------------------------ *
 * Insumos de impressão
 * ------------------------------------------------------------------ */

export type PrinterKind = "toner" | "tinta" | "termica";
export type SupplyCategory = "toner" | "tinta" | "drum" | "papel" | "etiqueta" | "ribbon";
export type SupplyUnit = "unidade" | "caixa" | "pacote" | "rolo" | "resma";
export type FormScope = "chamado" | "equipamento" | "impressora" | "insumo";
export type MovementKind = "entrada" | "saida";

/** Tecnologia da impressora define quais insumos ela consome. */
export const PRINTER_KINDS: Array<{ value: PrinterKind; label: string }> = [
  { value: "toner", label: "A4 · toner" },
  { value: "tinta", label: "A4 · tinta" },
  { value: "termica", label: "Térmica · etiqueta e ribbon" },
];

export const SUPPLY_CATEGORIES: Array<{ value: SupplyCategory; label: string }> = [
  { value: "toner", label: "Toner" },
  { value: "tinta", label: "Tinta" },
  { value: "drum", label: "Drum de imagem" },
  { value: "papel", label: "Papel A4" },
  { value: "etiqueta", label: "Etiquetas" },
  { value: "ribbon", label: "Ribbon" },
];

export const SUPPLY_UNITS: Array<{ value: SupplyUnit; label: string; plural: string }> = [
  { value: "unidade", label: "Unidade", plural: "unidades" },
  { value: "caixa", label: "Caixa", plural: "caixas" },
  { value: "pacote", label: "Pacote", plural: "pacotes" },
  { value: "rolo", label: "Rolo", plural: "rolos" },
  { value: "resma", label: "Resma", plural: "resmas" },
];

export const MOVEMENT_KINDS: Array<{ value: MovementKind; label: string }> = [
  { value: "entrada", label: "Entrada" },
  { value: "saida", label: "Saída" },
];

export function printerKindLabel(value: string): string {
  return PRINTER_KINDS.find((kind) => kind.value === value)?.label ?? value;
}

export function supplyCategoryLabel(value: string): string {
  return SUPPLY_CATEGORIES.find((category) => category.value === value)?.label ?? value;
}

export function supplyUnitLabel(value: string): string {
  return SUPPLY_UNITS.find((unit) => unit.value === value)?.label ?? value;
}

/** Insumos que cada tipo de impressora consome, para orientar o registro de saída. */
export function supplyCategoriesForPrinter(kind: PrinterKind): SupplyCategory[] {
  if (kind === "toner") return ["toner"];
  if (kind === "tinta") return ["tinta"];
  return ["etiqueta", "ribbon"];
}

export interface PrinterRow {
  id: number;
  name: string;
  kind: PrinterKind;
  asset_tag: string;
  brand: string;
  model: string;
  location: string;
  active: number;
  notes: string;
  photo_path: string;
  created_at: string;
  movements_count: number;
  last_movement_at: string | null;
}

export interface PrintSupplyRow {
  id: number;
  name: string;
  category: SupplyCategory;
  unit: SupplyUnit;
  min_stock: number;
  notes: string;
  photo_path: string;
  created_at: string;
  stock: number;
  movements_count: number;
  used_30d: number;
}

export interface TicketAttachment {
  id: number;
  ticket_id: number;
  file_name: string;
  stored_name: string;
  mime_type: string;
  size: number;
  created_at: string;
}

export function attachmentKind(mimeType: string): "image" | "video" | "document" {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  return "document";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface SupplyMovementRow {
  id: number;
  supply_id: number;
  printer_id: number | null;
  kind: MovementKind;
  quantity: number;
  notes: string;
  /** Preenchido quando esta movimentação foi desfeita por um lançamento compensatório. */
  reversed_at: string | null;
  reversed_by_id: number | null;
  /** Preenchido quando esta linha é o lançamento compensatório de outra movimentação. */
  reversal_of_id: number | null;
  created_at: string;
  supply_name: string;
  category: SupplyCategory;
  unit: SupplyUnit;
  printer_name: string | null;
  actor_name: string | null;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = minutes / 60;
  if (hours < 24) return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
  const days = hours / 24;
  return `${Number.isInteger(days) ? days : days.toFixed(1)} d`;
}
