export type Role = "admin" | "agente" | "solicitante";

export type TicketStatus =
  | "aberto"
  | "em_andamento"
  | "aguardando"
  | "resolvido"
  | "excluido"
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
  /** Filial principal do setor (opcional): a primeira escolhida no cadastro. */
  branch_id: number | null;
  branch_name: string | null;
  /** Todas as filiais do setor, na ordem do cadastro (a primeira é a principal). */
  branch_ids: number[];
  /** Nomes de todas as filiais separados por " · ". */
  branch_names: string | null;
  created_at: string;
  users_count: number;
}

/** Cidade cadastrada pelo administrador; agrupa as filiais. */
export interface CityRow {
  id: number;
  name: string;
  state: string;
  notes: string;
  created_at: string;
  branches_count: number;
}

/**
 * Filial de uma cidade. `technician_id` é o técnico responsável principal: os
 * chamados abertos por usuários desta filial são atribuídos a ele automaticamente.
 * `technician_ids`/`technician_names` trazem todos os responsáveis, na ordem escolhida.
 */
export interface BranchRow {
  id: number;
  city_id: number;
  name: string;
  technician_id: number | null;
  notes: string;
  created_at: string;
  city_name: string;
  city_state: string;
  technician_name: string | null;
  /** Todos os técnicos responsáveis, na ordem do cadastro (o primeiro é o principal). */
  technician_ids: number[];
  /** Nomes de todos os responsáveis separados por " · ". */
  technician_names: string | null;
  users_count: number;
  tickets_count: number;
}

export type EquipmentCategory = "computador" | "smartphone" | "monitor" | "rede" | "outro";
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
  branch_id: number | null;
  branch_name: string | null;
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
    value: "monitor",
    label: "TV/monitor",
    plural: "TVs e Monitores",
    path: "/admin/equipamentos/monitores",
  },
  {
    value: "rede",
    label: "Rede",
    plural: "Rede",
    path: "/admin/equipamentos/rede",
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
  { value: "perifericos", label: "Periféricos" },
];

/** Tipos usados pelas categorias próprias de TVs/monitores e de rede. */
export const MONITOR_EQUIPMENT_TYPES: Array<{ value: string; label: string }> = [
  { value: "monitores", label: "TV/Monitor" },
];

export const NETWORK_EQUIPMENT_TYPES: Array<{ value: string; label: string }> = [
  { value: "rede", label: "Rede" },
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
  branch_id: number | null;
  branch_name: string | null;
  /** Filiais do usuário (até duas), com a principal primeiro. */
  branch_ids?: number[];
  branch_names?: string | null;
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
  branch_id: number | null;
  created_at: string;
  updated_at: string;
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  due_response_at: string | null;
  due_resolution_at: string | null;
  /** Status anterior à resposta da equipe; restaurado quando o solicitante responde. */
  status_before_waiting: TicketStatus | null;
  /** 1 quando o chamado foi excluído: some das listas e fica na caixa de excluídos. */
  deleted_by_requester: number;
  deleted_at: string | null;
  /** Usuário que excluiu o chamado (dono da caixa de excluídos). */
  deleted_by: number | null;
  /** Hostname (ou IP) da máquina de onde o chamado foi aberto. */
  requester_host: string;
}

export interface TicketListItem extends TicketRow {
  requester_name: string;
  assignee_name: string | null;
  team_name: string | null;
  category_name: string | null;
  equipment_name: string | null;
  equipment_asset_tag: string | null;
  sector_name: string | null;
  branch_name: string | null;
  /** Nome de quem excluiu o chamado (coluna Usuário da caixa de excluídos). */
  deleted_by_name: string | null;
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
  excluido: "Excluído",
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

/** Estoque com o mesmo modelo para impressão e informática. */
export type SupplyArea = "impressao" | "informatica";

export const SUPPLY_AREAS: Array<{ value: SupplyArea; label: string; noun: string }> = [
  { value: "impressao", label: "Insumos de impressão", noun: "impressão" },
  { value: "informatica", label: "Insumos de informática", noun: "informática" },
];

export function supplyAreaLabel(value: string): string {
  return SUPPLY_AREAS.find((area) => area.value === value)?.label ?? value;
}

/** Área do insumo no formulário; ausente = insumos de impressão. */
export function supplyAreaFrom(value: unknown): SupplyArea {
  return value === "informatica" ? "informatica" : "impressao";
}

export type SupplyCategory =
  | "toner"
  | "tinta"
  | "drum"
  | "papel"
  | "etiqueta"
  | "ribbon"
  | "mouse"
  | "teclado"
  | "cabo"
  | "memoria"
  | "armazenamento"
  | "fonte"
  | "adaptador"
  | "webcam"
  | "headset"
  | "fone"
  | "teclado_mouse"
  | "outro";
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

export const SUPPLY_UNITS: Array<{
  value: SupplyUnit;
  label: string;
  plural: string;
  /** Unidade fora do cadastro novo, mantida só para registros já existentes. */
  retired?: boolean;
}> = [
  { value: "unidade", label: "Unidade", plural: "unidades" },
  { value: "caixa", label: "Caixa", plural: "caixas", retired: true },
  { value: "pacote", label: "Pacote", plural: "pacotes", retired: true },
  { value: "rolo", label: "Rolo", plural: "rolos" },
  { value: "resma", label: "Resma", plural: "resmas" },
];

/** Unidades oferecidas no cadastro de insumos (Caixa e Pacote foram retiradas). */
export const SUPPLY_UNIT_OPTIONS = SUPPLY_UNITS.filter((unit) => !unit.retired);

/** Categorias da informática: periféricos, peças e cabos do dia a dia. */
export const INFO_SUPPLY_CATEGORIES: Array<{ value: SupplyCategory; label: string }> = [
  { value: "mouse", label: "Mouse" },
  { value: "teclado", label: "Teclado" },
  { value: "teclado_mouse", label: "Teclado + Mouse" },
  { value: "cabo", label: "Cabo" },
  { value: "fone", label: "Fone" },
  { value: "fonte", label: "Fonte" },
  { value: "adaptador", label: "Adaptador" },
  { value: "webcam", label: "Webcam" },
  { value: "headset", label: "Headset" },
  { value: "outro", label: "Outro" },
];

/** Categorias retiradas do cadastro: seguem válidas só para registros já existentes. */
export const RETIRED_SUPPLY_CATEGORIES: Array<{ value: SupplyCategory; label: string }> = [
  { value: "memoria", label: "Memória" },
  { value: "armazenamento", label: "Armazenamento" },
];

/** Todas as categorias aceitas pelo banco, incluindo as retiradas do cadastro. */
export const ALL_SUPPLY_CATEGORIES: Array<{ value: SupplyCategory; label: string }> = [
  ...SUPPLY_CATEGORIES,
  ...INFO_SUPPLY_CATEGORIES,
  ...RETIRED_SUPPLY_CATEGORIES,
];

/** Unidades usadas pelos insumos de informática. */
export const INFO_SUPPLY_UNIT_OPTIONS: Array<{ value: SupplyUnit; label: string }> = [
  { value: "unidade", label: "Unidade" },
  { value: "caixa", label: "Caixa" },
  { value: "pacote", label: "Pacote" },
];

/** Categorias oferecidas no cadastro conforme a área do estoque. */
export function supplyCategoriesFor(area: SupplyArea) {
  return area === "informatica" ? INFO_SUPPLY_CATEGORIES : SUPPLY_CATEGORIES;
}

/** Unidades oferecidas no cadastro conforme a área do estoque. */
export function supplyUnitsFor(area: SupplyArea) {
  return area === "informatica" ? INFO_SUPPLY_UNIT_OPTIONS : SUPPLY_UNIT_OPTIONS;
}

export const MOVEMENT_KINDS: Array<{ value: MovementKind; label: string }> = [
  { value: "entrada", label: "Entrada" },
  { value: "saida", label: "Saída" },
];

export function printerKindLabel(value: string): string {
  return PRINTER_KINDS.find((kind) => kind.value === value)?.label ?? value;
}

export function supplyCategoryLabel(value: string): string {
  return ALL_SUPPLY_CATEGORIES.find((category) => category.value === value)?.label ?? value;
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
  branch_id: number | null;
  branch_name: string | null;
  /** Situação do equipamento: em_uso, livre, manutencao, defeito ou descartado. */
  status: string;
  /** Derivado da situação: 0 apenas para descartadas. */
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
  /** Modelo do insumo (ex.: MX Master 3); vazio quando não informado. */
  model: string;
  area: SupplyArea;
  category: SupplyCategory;
  unit: SupplyUnit;
  min_stock: number;
  branch_id: number | null;
  branch_name: string | null;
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

/**
 * Caminho público de um arquivo guardado. Arquivos novos na nuvem ficam com a URL do
 * Vercel Blob gravada em `stored_name`; os antigos e os da máquina local continuam
 * como `/uploads/<nome>`. A função é usada também no navegador, por isso não lê disco.
 */
export function uploadPublicPath(storedName: string): string {
  if (/^https:\/\//i.test(storedName)) return storedName;
  if (storedName.startsWith("/uploads/")) return storedName;
  return `/uploads/${storedName}`;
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
  /** Equipamento de destino das movimentações de insumos de informática. */
  equipment_id: number | null;
  equipment_name: string | null;
  kind: MovementKind;
  quantity: number;
  notes: string;
  /** Preenchido quando esta movimentação foi desfeita por um lançamento compensatório. */
  reversed_at: string | null;
  reversed_by_id: number | null;
  /** Preenchido quando esta linha é o lançamento compensatório de outra movimentação. */
  reversal_of_id: number | null;
  /** Data efetiva da movimentação (AAAA-MM-DD); nas antigas, a data do registro. */
  moved_at: string | null;
  /** Setor que solicitou a resma (movimentações de papel A4). */
  sector_id: number | null;
  sector_name: string | null;
  /** Usuário que solicitou a resma (movimentações de papel A4). */
  requester_id: number | null;
  requester_name: string | null;
  created_at: string;
  supply_name: string;
  category: SupplyCategory;
  unit: SupplyUnit;
  area: SupplyArea;
  printer_name: string | null;
  actor_name: string | null;
}

/** Data sem hora (dd/mm/aaaa) a partir de AAAA-MM-DD ou de um carimbo ISO completo. */
export function formatDateOnly(value: string | null): string {
  if (!value) return "—";
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (parts) return `${parts[3]}/${parts[2]}/${parts[1]}`;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(parsed);
}

/** Data de hoje (AAAA-MM-DD) no fuso de São Paulo, para campos de data do formulário. */
export function todayDateValue(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = minutes / 60;
  if (hours < 24) return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
  const days = hours / 24;
  return `${Number.isInteger(days) ? days : days.toFixed(1)} d`;
}
