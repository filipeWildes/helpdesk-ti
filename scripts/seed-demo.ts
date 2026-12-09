import fs from "node:fs";
import path from "node:path";
import { getDb, hashPassword } from "../lib/db.ts";
import { UPLOAD_DIR } from "../lib/uploads.ts";

const db = getDb();
const now = Date.now();

function addLog(input: {
  kind: string;
  action: string;
  summary: string;
  detail?: string;
  actorName?: string;
  userName?: string;
  ticketId?: number | null;
  equipmentId?: number | null;
  equipmentName?: string;
  teamId?: number | null;
  teamName?: string;
  priority?: string;
}) {
  db.prepare(
    `INSERT INTO activity_logs (
       kind, action, actor_name, user_name, ticket_id, equipment_id, equipment_name,
       team_id, team_name, priority, summary, detail, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    input.kind,
    input.action,
    input.actorName ?? "",
    input.userName ?? "",
    input.ticketId ?? null,
    input.equipmentId ?? null,
    input.equipmentName ?? "",
    input.teamId ?? null,
    input.teamName ?? "",
    input.priority ?? "",
    input.summary,
    input.detail ?? "",
    iso(new Date()),
  );
}
const iso = (date: Date | number) => new Date(date).toISOString();
const daysAgo = (days: number, hour = 9) => {
  const date = new Date(now - days * 864e5);
  date.setHours(hour, 15, 0, 0);
  return date;
};
const writeSvg = (name: string, label: string, sub: string, from: string, to: string) => {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const file = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(file)) {
    const safe = (value: string) =>
      value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    fs.writeFileSync(
      file,
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
        <rect width="800" height="600" rx="36" fill="url(#g)"/>
        <circle cx="650" cy="110" r="150" fill="white" opacity=".10"/>
        <circle cx="100" cy="520" r="190" fill="white" opacity=".08"/>
        <rect x="70" y="120" width="660" height="360" rx="28" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.35)" stroke-width="3"/>
        <text x="400" y="285" text-anchor="middle" font-family="Arial, sans-serif" font-size="52" font-weight="700" fill="white">${safe(label)}</text>
        <text x="400" y="345" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" fill="white" opacity=".85">${safe(sub)}</text>
        <text x="400" y="530" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="white" opacity=".65">HelpDesk TI · imagem demonstrativa</text>
      </svg>`,
    );
  }
  return `/uploads/${name}`;
};

const sectors = [
  "Administrativo",
  "Financeiro",
  "Comercial",
  "Recursos Humanos",
  "Logística",
  "Diretoria",
  "Tecnologia da Informação",
];
for (const name of sectors) {
  db.prepare("INSERT OR IGNORE INTO sectors (name, notes, created_at) VALUES (?, ?, ?)").run(
    name,
    `Área de ${name.toLowerCase()}`,
    iso(daysAgo(120)),
  );
}
const sectorId = (name: string) =>
  (db.prepare("SELECT id FROM sectors WHERE name = ?").get(name) as { id: number }).id;

const teamRows = ["Infraestrutura", "Suporte Nível 1", "Sistemas"].map((name) => {
  db.prepare(
    "INSERT OR IGNORE INTO teams (name, description, response_minutes, resolution_minutes, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(name, `Fila ${name}`, name === "Infraestrutura" ? 30 : 60, name === "Infraestrutura" ? 240 : 480, iso(daysAgo(120)));
  return db.prepare("SELECT id, name FROM teams WHERE name = ?").get(name) as {
    id: number;
    name: string;
  };
});
const teamId = (name: string) => teamRows.find((team) => team.name === name)?.id ?? null;

const demoUsers = [
  ["Mariana Alves", "mariana.alves", "mariana.alves@empresa.com.br", "Financeiro", "solicitante", null],
  ["Rafael Nogueira", "rafael.nogueira", "rafael.nogueira@empresa.com.br", "Comercial", "solicitante", null],
  ["Camila Ferreira", "camila.ferreira", "camila.ferreira@empresa.com.br", "Recursos Humanos", "solicitante", null],
  ["Bruno Carvalho", "bruno.carvalho", "bruno.carvalho@empresa.com.br", "Logística", "solicitante", null],
  ["Fernanda Lima", "fernanda.lima", "fernanda.lima@empresa.com.br", "Administrativo", "solicitante", null],
  ["Juliana Castro", "juliana.castro", "juliana.castro@empresa.com.br", "Diretoria", "solicitante", null],
  ["Thiago Mendes", "thiago.mendes", "thiago.mendes@empresa.com.br", "Comercial", "solicitante", null],
  ["Renata Oliveira", "renata.oliveira", "renata.oliveira@empresa.com.br", "Financeiro", "solicitante", null],
  ["Lucas Martins", "lucas.martins", "lucas.martins@empresa.com.br", "Tecnologia da Informação", "agente", "Suporte Nível 1"],
  ["Patrícia Souza", "patricia.souza", "patricia.souza@empresa.com.br", "Tecnologia da Informação", "agente", "Infraestrutura"],
  ["Marcelo Pires", "marcelo.pires", "marcelo.pires@empresa.com.br", "Tecnologia da Informação", "agente", "Sistemas"],
  ["Eduardo Ramos", "eduardo.ramos", "eduardo.ramos@empresa.com.br", "Tecnologia da Informação", "admin", null],
] as const;

const userIds = new Map<string, number>();
for (const [index, user] of demoUsers.entries()) {
  const [name, login, email, sector, role, team] = user;
  const existing = db.prepare("SELECT id FROM users WHERE login = ?").get(login) as
    | { id: number }
    | undefined;
  if (existing) {
    userIds.set(login, existing.id);
    continue;
  }
  const photo = writeSvg(
    `seed-user-${index + 1}.svg`,
    name.split(" ").map((part) => part[0]).slice(0, 2).join(""),
    name,
    ["#4338ca", "#7c3aed", "#0f766e", "#0369a1"][index % 4],
    ["#1e1b4b", "#312e81", "#134e4a", "#0c4a6e"][index % 4],
  );
  const created = db
    .prepare(
      `INSERT INTO users (name, login, email, sector_id, password_hash, role, team_id, photo_path, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    )
    .run(
      name,
      login,
      email,
      sectorId(sector),
      hashPassword("Helpdesk@2026"),
      role,
      team ? teamId(team) : null,
      photo,
      iso(daysAgo(90 - index)),
    );
  userIds.set(login, Number(created.lastInsertRowid));
}
const uid = (login: string) =>
  userIds.get(login) ??
  (db.prepare("SELECT id FROM users WHERE login = ?").get(login) as { id: number }).id;

type EquipmentSeed = {
  name: string;
  category: "computador" | "smartphone" | "impressora" | "outro";
  type: string;
  brand: string;
  model: string;
  asset: string;
  serial: string;
  location: string;
  user?: string;
  status: string;
  printerKind?: string;
  processor?: string;
  ram?: string;
  storage?: string;
  phone?: string;
};

const equipmentSeed: EquipmentSeed[] = [
  { name: "Dell Latitude 5440 · Financeiro", category: "computador", type: "notebook", brand: "Dell", model: "Latitude 5440", asset: "PAT-2026-0011", serial: "8H2K4L3", location: "Financeiro · 2º andar", user: "mariana.alves", status: "em_uso", processor: "Intel Core i5-1335U", ram: "16 GB", storage: "512 GB SSD" },
  { name: "Lenovo ThinkPad E14 · Comercial", category: "computador", type: "notebook", brand: "Lenovo", model: "ThinkPad E14 Gen 5", asset: "PAT-2026-0012", serial: "PF4X2M8", location: "Comercial · 3º andar", user: "rafael.nogueira", status: "em_uso", processor: "AMD Ryzen 5 7530U", ram: "16 GB", storage: "512 GB SSD" },
  { name: "HP ProBook 450 G10 · RH", category: "computador", type: "notebook", brand: "HP", model: "ProBook 450 G10", asset: "PAT-2026-0013", serial: "5CD4A1K", location: "RH · 1º andar", user: "camila.ferreira", status: "em_uso", processor: "Intel Core i7-1355U", ram: "16 GB", storage: "1 TB SSD" },
  { name: "Dell OptiPlex 7010 · Recepção", category: "computador", type: "desktop", brand: "Dell", model: "OptiPlex 7010", asset: "PAT-2026-0014", serial: "G7T8R2J", location: "Recepção · térreo", user: "fernanda.lima", status: "em_uso", processor: "Intel Core i5-13500", ram: "8 GB", storage: "256 GB SSD" },
  { name: "Apple MacBook Air M2 · Diretoria", category: "computador", type: "notebook", brand: "Apple", model: "MacBook Air M2", asset: "PAT-2026-0015", serial: "C02ZX1Q", location: "Diretoria · 4º andar", user: "juliana.castro", status: "em_uso", processor: "Apple M2", ram: "16 GB", storage: "512 GB SSD" },
  { name: "Acer TravelMate P214 · Logística", category: "computador", type: "notebook", brand: "Acer", model: "TravelMate P214-54", asset: "PAT-2026-0016", serial: "NXVL3AL", location: "Logística · galpão", user: "bruno.carvalho", status: "em_uso", processor: "Intel Core i5-1235U", ram: "8 GB", storage: "256 GB SSD" },
  { name: "Lenovo IdeaCentre 3 · Administrativo", category: "computador", type: "desktop", brand: "Lenovo", model: "IdeaCentre 3", asset: "PAT-2026-0017", serial: "MJ0Y7B2", location: "Administrativo · 2º andar", user: "thiago.mendes", status: "em_uso", processor: "AMD Ryzen 5 5600G", ram: "12 GB", storage: "512 GB SSD" },
  { name: "Dell Vostro 3020 · Reserva", category: "computador", type: "desktop", brand: "Dell", model: "Vostro 3020", asset: "PAT-2026-0018", serial: "H4K2N6P", location: "TI · armário de reserva", status: "livre", processor: "Intel Core i3-13100", ram: "8 GB", storage: "256 GB SSD" },
  { name: "iPhone 13 · Diretoria", category: "smartphone", type: "celular", brand: "Apple", model: "iPhone 13", asset: "PAT-2026-0021", serial: "F2LZX9Q", location: "Diretoria · 4º andar", user: "juliana.castro", status: "em_uso", phone: "(11) 98812-4401" },
  { name: "Galaxy S23 · Comercial", category: "smartphone", type: "celular", brand: "Samsung", model: "Galaxy S23", asset: "PAT-2026-0022", serial: "R58T2K1", location: "Comercial · 3º andar", user: "rafael.nogueira", status: "em_uso", phone: "(11) 97741-2208" },
  { name: "Moto G84 · Logística", category: "smartphone", type: "celular", brand: "Motorola", model: "Moto G84 5G", asset: "PAT-2026-0023", serial: "ZY22K9D", location: "Logística · galpão", user: "bruno.carvalho", status: "em_uso", phone: "(11) 96622-1844" },
  { name: "iPad 9ª geração · RH", category: "smartphone", type: "celular", brand: "Apple", model: "iPad 9ª geração", asset: "PAT-2026-0024", serial: "DMPX2L7", location: "RH · 1º andar", user: "camila.ferreira", status: "em_uso", phone: "(11) 95511-3377" },
  { name: "Galaxy Tab A9 · Reserva", category: "smartphone", type: "celular", brand: "Samsung", model: "Galaxy Tab A9", asset: "PAT-2026-0025", serial: "R9K4T1M", location: "TI · armário de reserva", status: "livre" },
  { name: "HP LaserJet Pro M404dn · Financeiro", category: "impressora", printerKind: "toner", type: "impressora", brand: "HP", model: "LaserJet Pro M404dn", asset: "PAT-2026-0031", serial: "VNB3K120", location: "Financeiro · 2º andar", status: "em_uso" },
  { name: "Brother HL-L2352DW · RH", category: "impressora", printerKind: "toner", type: "impressora", brand: "Brother", model: "HL-L2352DW", asset: "PAT-2026-0032", serial: "U63821B", location: "RH · 1º andar", status: "em_uso" },
  { name: "Epson EcoTank L3250 · Administrativo", category: "impressora", printerKind: "tinta", type: "impressora", brand: "Epson", model: "EcoTank L3250", asset: "PAT-2026-0033", serial: "X7N2L5Q", location: "Administrativo · 2º andar", status: "em_uso" },
  { name: "Zebra ZD220 · Expedição", category: "impressora", printerKind: "termica", type: "impressora", brand: "Zebra", model: "ZD220", asset: "PAT-2026-0034", serial: "D3Z22018", location: "Logística · expedição", user: "bruno.carvalho", status: "em_uso" },
  { name: "Switch Cisco Catalyst 1000 · Rack principal", category: "outro", type: "rede", brand: "Cisco", model: "Catalyst 1000-24T", asset: "PAT-2026-0041", serial: "FOC2418X", location: "Rack principal · térreo", status: "em_uso" },
  { name: "Access Point Ubiquiti U6+ · 3º andar", category: "outro", type: "rede", brand: "Ubiquiti", model: "UniFi U6+", asset: "PAT-2026-0042", serial: "UBNT6P18", location: "Comercial · 3º andar", status: "em_uso" },
  { name: "Nobreak APC Smart-UPS 1500VA · Rack", category: "outro", type: "energia", brand: "APC", model: "Smart-UPS 1500VA", asset: "PAT-2026-0043", serial: "AS1539K", location: "Rack principal · térreo", status: "em_uso" },
  { name: "Câmera Intelbras VIP 3230 · Recepção", category: "outro", type: "cftv_seguranca", brand: "Intelbras", model: "VIP 3230 B SL", asset: "PAT-2026-0044", serial: "IZ3230P7", location: "Recepção · térreo", status: "em_uso" },
  { name: "NVR Intelbras NVD 1408 · CFTV", category: "outro", type: "cftv_seguranca", brand: "Intelbras", model: "NVD 1408", asset: "PAT-2026-0045", serial: "NVD1408X", location: "Rack principal · térreo", status: "em_uso" },
  { name: "Monitor Dell P2422H · Financeiro", category: "outro", type: "monitores", brand: "Dell", model: "P2422H", asset: "PAT-2026-0046", serial: "CN0P2422", location: "Financeiro · 2º andar", user: "renata.oliveira", status: "em_uso" },
  { name: "Dock Station Lenovo USB-C · Comercial", category: "outro", type: "perifericos", brand: "Lenovo", model: "ThinkPad Universal USB-C Dock", asset: "PAT-2026-0047", serial: "DOCK40AY", location: "Comercial · 3º andar", user: "rafael.nogueira", status: "em_uso" },
  { name: "Kit teclado e mouse Logitech MK540 · Reserva", category: "outro", type: "perifericos", brand: "Logitech", model: "MK540 Advanced", asset: "PAT-2026-0048", serial: "LGMK5401", location: "TI · armário de reserva", status: "livre" },
  { name: "Memória Kingston 8GB DDR4 · Reserva", category: "outro", type: "componentes", brand: "Kingston", model: "KVR26N19S8/8", asset: "PAT-2026-0049", serial: "KG8GB2601", location: "TI · bancada", status: "livre" },
  { name: "Suporte articulado de monitor · Administrativo", category: "outro", type: "equipamento_apoio", brand: "Multilaser", model: "Suporte VESA 32", asset: "PAT-2026-0050", serial: "MLVESA32", location: "Administrativo · 2º andar", status: "em_uso" },
];

const equipmentIds = new Map<string, number>();
for (const [index, item] of equipmentSeed.entries()) {
  const existing = db.prepare("SELECT id FROM equipment WHERE asset_tag = ?").get(item.asset) as
    | { id: number }
    | undefined;
  if (existing) {
    equipmentIds.set(item.asset, existing.id);
    continue;
  }
  const photo = writeSvg(
    `seed-equipment-${index + 1}.svg`,
    item.model,
    `${item.brand} · ${item.asset}`,
    ["#1d4ed8", "#0f766e", "#7c3aed", "#b45309", "#be123c"][index % 5],
    ["#0f172a", "#022c22", "#2e1065", "#451a03", "#4c0519"][index % 5],
  );
  const created = db
    .prepare(
      `INSERT INTO equipment (
         category, printer_kind, name, asset_tag, photo_path, type, brand, model, serial, location,
         user_id, sector_id, status, processor, ram, storage_type, phone_number, notes, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      item.category,
      item.printerKind ?? "",
      item.name,
      item.asset,
      photo,
      item.type,
      item.brand,
      item.model,
      item.serial,
      item.location,
      item.user ? uid(item.user) : null,
      null,
      item.status,
      item.processor ?? "",
      item.ram ?? "",
      item.storage ?? "",
      item.phone ?? "",
      `Item de demonstração · ${item.asset}`,
      iso(daysAgo(75 - index)),
    );
  equipmentIds.set(item.asset, Number(created.lastInsertRowid));
  addLog({
    kind: "equipamento",
    action: "Cadastro",
    summary: `Equipamento cadastrado: ${item.name}`,
    detail: `Patrimônio: ${item.asset}`,
    actorName: "Eduardo Ramos",
    equipmentId: Number(created.lastInsertRowid),
    equipmentName: item.name,
  });
}

const supplies = [
  ["Toner HP 58A preto", "toner", "unidade", 4, "HP LaserJet Pro M404dn"],
  ["Toner Brother TN-660", "toner", "unidade", 3, "Brother HL-L2352DW"],
  ["Tinta Epson 003 preta", "tinta", "unidade", 5, "Epson EcoTank L3250"],
  ["Drum de imagem Brother DR-2405", "drum", "unidade", 2, "Brother HL-L2352DW"],
  ["Papel A4 75g", "papel", "resma", 10, "Uso geral do escritório"],
  ["Etiqueta Zebra 100 x 50 mm", "etiqueta", "rolo", 4, "Zebra ZD220"],
  ["Ribbon Zebra resina preto", "ribbon", "rolo", 2, "Zebra ZD220"],
] as const;
const supplyIds = new Map<string, number>();
for (const [index, [name, category, unit, minStock, notes]] of supplies.entries()) {
  const existing = db.prepare("SELECT id FROM print_supplies WHERE name = ?").get(name) as
    | { id: number }
    | undefined;
  if (existing) {
    supplyIds.set(name, existing.id);
    continue;
  }
  const photo = writeSvg(
    `seed-supply-${index + 1}.svg`,
    name,
    `${category.toUpperCase()} · estoque`,
    ["#0f766e", "#b45309", "#0369a1", "#7c3aed"][index % 4],
    ["#042f2e", "#431407", "#082f49", "#2e1065"][index % 4],
  );
  const created = db
    .prepare(
      "INSERT INTO print_supplies (name, category, unit, min_stock, notes, photo_path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(name, category, unit, minStock, notes, photo, iso(daysAgo(70 - index)));
  supplyIds.set(name, Number(created.lastInsertRowid));
  addLog({ kind: "insumo", action: "Cadastro", summary: `Insumo cadastrado: ${name}`, actorName: "Eduardo Ramos" });
}

const movementCount = db.prepare("SELECT COUNT(*) AS total FROM print_supply_movements").get() as {
  total: number;
};
if (movementCount.total === 0) {
  const entries: Array<[string, number, string]> = [
    ["Toner HP 58A preto", 12, "Compra mensal"],
    ["Toner Brother TN-660", 8, "Compra mensal"],
    ["Tinta Epson 003 preta", 10, "Compra trimestral"],
    ["Drum de imagem Brother DR-2405", 4, "Reposição preventiva"],
    ["Papel A4 75g", 40, "Compra trimestral"],
    ["Etiqueta Zebra 100 x 50 mm", 12, "Compra mensal"],
    ["Ribbon Zebra resina preto", 6, "Compra mensal"],
  ];
  for (const [name, quantity, notes] of entries) {
    db.prepare(
      "INSERT INTO print_supply_movements (supply_id, kind, quantity, actor_id, notes, created_at) VALUES (?, 'entrada', ?, ?, ?, ?)",
    ).run(supplyIds.get(name), quantity, uid("eduardo.ramos"), notes, iso(daysAgo(35, 10)));
  }
  const exits: Array<[string, number, string, string]> = [
    ["Toner HP 58A preto", 2, "PAT-2026-0031", "Troca no Financeiro"],
    ["Toner Brother TN-660", 1, "PAT-2026-0032", "Troca no RH"],
    ["Tinta Epson 003 preta", 2, "PAT-2026-0033", "Reabastecimento do Administrativo"],
    ["Drum de imagem Brother DR-2405", 1, "PAT-2026-0032", "Substituição preventiva"],
    ["Papel A4 75g", 6, "PAT-2026-0031", "Reposição das impressoras"],
    ["Etiqueta Zebra 100 x 50 mm", 3, "PAT-2026-0034", "Expedição da semana"],
    ["Ribbon Zebra resina preto", 1, "PAT-2026-0034", "Expedição da semana"],
  ];
  for (const [name, quantity, asset, notes] of exits) {
    db.prepare(
      "INSERT INTO print_supply_movements (supply_id, printer_id, kind, quantity, actor_id, notes, created_at) VALUES (?, ?, 'saida', ?, ?, ?, ?)",
    ).run(supplyIds.get(name), equipmentIds.get(asset), quantity, uid("patricia.souza"), notes, iso(daysAgo(8, 14)));
  }
}

const categories = db.prepare("SELECT id, name FROM categories").all() as Array<{
  id: number;
  name: string;
}>;
const categoryId = (name: string) => categories.find((category) => category.name === name)?.id ?? null;

const ticketsSeed = [
  ["Notebook não conecta ao Wi-Fi do 2º andar", "O Dell Latitude do Financeiro perde a conexão Wi-Fi intermitentemente desde ontem. Já reiniciei o notebook e o roteador, sem resolver.", "Rede e Internet", "mariana.alves", "lucas.martins", "Suporte Nível 1", "aberto", "alta", 1, "PAT-2026-0011"],
  ["Solicitação de acesso ao DBS Core", "Preciso de acesso de consulta ao módulo financeiro do DBS Core para fechamento mensal.", "DBS Core", "renata.oliveira", "marcelo.pires", "Sistemas", "em_andamento", "media", 2, null],
  ["Impressora do RH apresentando atolamento", "A Brother HL-L2352DW está atolando papel a cada impressão. A bandeja está limpa e o papel é novo.", "Impressoras", "camila.ferreira", "patricia.souza", "Infraestrutura", "resolvido", "media", 4, "PAT-2026-0032"],
  ["E-mail corporativo sem receber mensagens", "Minha caixa de entrada não recebe mensagens externas desde a manhã. O Outlook mostra erro de sincronização.", "E-mail", "rafael.nogueira", "lucas.martins", "Suporte Nível 1", "em_andamento", "alta", 1, "PAT-2026-0012"],
  ["Instalação do Microsoft 365 no notebook novo", "Recebi o notebook de reposição e preciso do pacote Microsoft 365 configurado com minha conta.", "Microsoft 365", "fernanda.lima", "lucas.martins", "Suporte Nível 1", "aguardando", "baixa", 5, "PAT-2026-0014"],
  ["Câmera da recepção sem imagem", "A câmera Intelbras da recepção está offline no NVR desde a queda de energia.", "CFTV", "juliana.castro", "patricia.souza", "Infraestrutura", "aberto", "media", 1, "PAT-2026-0044"],
  ["Restauração de arquivo no backup", "Preciso restaurar a planilha de conciliação de agosto que foi sobrescrita por engano.", "Backup e Recuperação", "mariana.alves", "marcelo.pires", "Sistemas", "resolvido", "alta", 7, null],
  ["Solicitação de monitor adicional", "Gostaria de um segundo monitor para acompanhar as planilhas do fechamento.", "Solicitação de Equipamentos", "renata.oliveira", "lucas.martins", "Suporte Nível 1", "aberto", "baixa", 3, "PAT-2026-0046"],
  ["Instalação do Power BI Desktop", "Preciso do Power BI Desktop para montar os relatórios de vendas.", "Solicitação de Software", "thiago.mendes", "marcelo.pires", "Sistemas", "aguardando", "media", 6, "PAT-2026-0017"],
  ["Telefone IP da diretoria sem tom", "O ramal da diretoria não tem tom de discagem. O cabo já foi testado.", "Telefonia", "juliana.castro", "patricia.souza", "Infraestrutura", "em_andamento", "alta", 2, null],
  ["Troca de HD por SSD no computador antigo", "O computador da recepção está muito lento para abrir o sistema. Solicito avaliação e troca por SSD.", "Hardware", "fernanda.lima", "patricia.souza", "Infraestrutura", "aberto", "media", 3, "PAT-2026-0014"],
  ["Senha do sistema de ponto expirada", "Não consigo acessar o sistema de ponto após a troca de senha. Preciso de redefinição.", "Acessos e Permissões", "camila.ferreira", "lucas.martins", "Suporte Nível 1", "excluido", "baixa", 10, null],
  ["Dúvida sobre abertura de chamado no portal", "Como anexo um print ao chamado? Estou com dificuldade para enviar o arquivo.", "Helpdesk", "bruno.carvalho", "lucas.martins", "Suporte Nível 1", "excluido", "baixa", 12, null],
  ["Solicitação de acesso à pasta de Logística", "Preciso de acesso à pasta compartilhada de romaneios no servidor de arquivos.", "Acessos e Permissões", "thiago.mendes", "marcelo.pires", "Sistemas", "resolvido", "media", 8, null],
  ["Sistema de estoque lento no fim do dia", "O DBS Core fica muito lento entre 17h e 18h, principalmente na baixa de estoque.", "DBS Core", "bruno.carvalho", "marcelo.pires", "Sistemas", "em_andamento", "alta", 4, null],
  ["Substituição de toner na impressora do Financeiro", "A impressora HP está com aviso de toner baixo. Solicito a substituição.", "Impressoras", "mariana.alves", "patricia.souza", "Infraestrutura", "resolvido", "baixa", 9, "PAT-2026-0031"],
  ["Configuração de novo iPhone", "Recebi o iPhone 13 e preciso configurar e-mail, Teams e acesso ao Wi-Fi corporativo.", "Telefonia", "juliana.castro", "lucas.martins", "Suporte Nível 1", "resolvido", "media", 11, "PAT-2026-0021"],
  ["Suspeita de phishing em mensagem", "Recebi um e-mail pedindo atualização de senha com um link suspeito. Encaminhei para análise.", "E-mail", "fernanda.lima", "marcelo.pires", "Sistemas", "excluido", "critica", 14, null],
  ["Nobreak do rack apitando", "O nobreak APC está apitando de forma contínua e o painel indica bateria substituída.", "CFTV", "lucas.martins", "patricia.souza", "Infraestrutura", "aberto", "critica", 0, "PAT-2026-0043"],
  ["Ajuste no relatório de chamados", "O relatório de chamados precisa incluir a categoria e o patrimônio do equipamento.", "Outros", "eduardo.ramos", "marcelo.pires", "Sistemas", "aguardando", "baixa", 5, null],
] as const;

const attachmentArt = ["#991b1b", "#1e40af", "#047857"];
for (const [index, ticket] of ticketsSeed.entries()) {
  const [subject, description, category, requester, assignee, team, status, priority, age, asset] = ticket;
  const already = db.prepare("SELECT id FROM tickets WHERE subject = ?").get(subject) as
    | { id: number }
    | undefined;
  if (already) continue;
  const created = daysAgo(age, 8 + (index % 8));
  const firstResponse =
    status === "aberto" ? null : iso(new Date(created.getTime() + (1 + (index % 3)) * 3600_000));
  const resolved =
    status === "resolvido" || status === "excluido"
      ? iso(new Date(created.getTime() + (8 + (index % 4)) * 3600_000))
      : null;
  const closed = status === "excluido" ? iso(new Date(created.getTime() + 30 * 3600_000)) : null;
  const dueResponse = team ? iso(new Date(created.getTime() + 4 * 3600_000)) : null;
  const dueResolution = team ? iso(new Date(created.getTime() + 48 * 3600_000)) : null;
  const updated = resolved ?? firstResponse ?? iso(created);
  const result = db
    .prepare(
      `INSERT INTO tickets (
         subject, description, status, priority, channel, requester_id, assignee_id, team_id,
         category_id, equipment_id, sector_id, created_at, updated_at, first_response_at,
         resolved_at, closed_at, due_response_at, due_resolution_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      subject,
      description,
      status,
      priority,
      ["portal", "email", "telefone", "presencial"][index % 4],
      uid(requester),
      staffLogin(assignee),
      teamId(team),
      categoryId(category),
      asset ? equipmentIds.get(asset) : null,
      (db.prepare("SELECT sector_id FROM users WHERE login = ?").get(requester) as { sector_id: number | null }).sector_id,
      iso(created),
      updated,
      firstResponse,
      resolved,
      closed,
      dueResponse,
      dueResolution,
    );
  const ticketId = Number(result.lastInsertRowid);
  db.prepare(
    "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'criado', ?, ?)",
  ).run(ticketId, uid(requester), team ? team : "Sem fila", iso(created));
  if (assignee && status !== "aberto") {
    db.prepare(
      "INSERT INTO ticket_events (ticket_id, actor_id, kind, detail, created_at) VALUES (?, ?, 'atribuicao', ?, ?)",
    ).run(ticketId, staffLogin(assignee), assignee, firstResponse ?? iso(created));
  }
  if (index < 14) {
    db.prepare(
      "INSERT INTO ticket_messages (ticket_id, author_id, body, internal, created_at) VALUES (?, ?, ?, 0, ?)",
    ).run(
      ticketId,
      staffLogin(assignee) ?? uid("lucas.martins"),
      [
        "Recebemos o chamado e já iniciamos a análise. Vou manter o retorno por aqui.",
        "Fiz uma verificação inicial e o procedimento segue em andamento.",
        "O ajuste foi aplicado. Pode validar e confirmar se o problema foi resolvido?",
        "Preciso de uma informação adicional para concluir o atendimento.",
      ][index % 4],
      firstResponse ?? iso(created),
    );
  }
  if (index < 6) {
    const art = attachmentArt[index % attachmentArt.length];
    const storedName = `seed-print-${index + 1}.svg`;
    writeSvg(storedName, "Print do chamado", subject.slice(0, 54), art, "#0f172a");
    db.prepare(
      "INSERT INTO ticket_attachments (ticket_id, file_name, stored_name, mime_type, size, created_at) VALUES (?, ?, ?, 'image/svg+xml', ?, ?)",
    ).run(ticketId, `print-${ticketId}.svg`, storedName, 18000, iso(created));
  }
  addLog({
    kind: "chamado",
    action: "Abertura",
    summary: `Chamado aberto: ${subject}`,
    detail: `Solicitante: ${requester} · ${team ?? "Sem fila"}`,
    actorName: requester,
    userName: requester,
    ticketId,
    equipmentId: asset ? equipmentIds.get(asset) : null,
    equipmentName: asset ? equipmentSeed.find((item) => item.asset === asset)?.name ?? "" : "",
    teamId: team ? teamId(team) : null,
    teamName: team ?? "",
    priority,
  });
}

function staffLogin(login: string): number {
  return uid(login);
}

console.log({
  users: (db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n,
  equipment: (db.prepare("SELECT COUNT(*) AS n FROM equipment").get() as { n: number }).n,
  supplies: (db.prepare("SELECT COUNT(*) AS n FROM print_supplies").get() as { n: number }).n,
  tickets: (db.prepare("SELECT COUNT(*) AS n FROM tickets").get() as { n: number }).n,
  attachments: (db.prepare("SELECT COUNT(*) AS n FROM ticket_attachments").get() as { n: number }).n,
  logs: (db.prepare("SELECT COUNT(*) AS n FROM activity_logs").get() as { n: number }).n,
});
