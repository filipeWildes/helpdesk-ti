import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Gera arquivos XLSX (Excel) sem dependência externa: o pacote é um ZIP com
 * entradas armazenadas (sem compressão) e o XML segue o OOXML mínimo que o
 * Excel, o LibreOffice e o Google Sheets abrem. Os textos usam `inlineStr`, para
 * dispensar a tabela de strings compartilhadas.
 */

export type CellValue = string | number | null | undefined;

export interface XlsxSection {
  /** Título da tabela dentro da planilha. */
  heading?: string;
  columns: string[];
  /** Larguras das colunas em caracteres (opcional). */
  widths?: number[];
  rows: CellValue[][];
  /** Linha de total, com o mesmo número de colunas. */
  totalRow?: CellValue[];
}

export interface XlsxSheet {
  name: string;
  title: string;
  subtitle?: string;
  /** Linhas curtas de contexto (período, filtros, totais). */
  meta?: string[];
  sections: XlsxSection[];
}

/** Cores da marca usadas na interface (indigo 600) e nos tons de apoio. */
const INDIGO = "FF4F46E5";
const INDIGO_SOFT = "FFEEF2FF";
const SLATE_900 = "FF1E293B";
const SLATE_500 = "FF64748B";
const LINE = "FFE2E8F0";
const WHITE = "FFFFFFFF";

const STYLE = {
  default: 0,
  title: 1,
  header: 2,
  body: 3,
  meta: 4,
  total: 5,
  heading: 6,
} as const;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let value = i;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[i] = value >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Buffer;
}

/** ZIP com entradas armazenadas (método 0), suficiente para um pacote OOXML. */
function zip(entries: ZipEntry[]): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  const now = new Date();
  const time =
    ((now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)) & 0xffff;
  const date =
    (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(size, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(time, 12);
    header.writeUInt16LE(date, 14);
    header.writeUInt32LE(crc, 16);
    header.writeUInt32LE(size, 20);
    header.writeUInt32LE(size, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt16LE(0, 30);
    header.writeUInt16LE(0, 32);
    header.writeUInt16LE(0, 34);
    header.writeUInt16LE(0, 36);
    header.writeUInt32LE(0, 38);
    header.writeUInt32LE(offset, 42);

    parts.push(local, name, entry.data);
    central.push(header, name);
    offset += local.length + name.length + size;
  }

  const centralBuffer = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...parts, centralBuffer, end]);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function columnLetter(index: number): string {
  let value = index + 1;
  let letters = "";
  while (value > 0) {
    const rest = (value - 1) % 26;
    letters = String.fromCharCode(65 + rest) + letters;
    value = Math.floor((value - 1) / 26);
  }
  return letters;
}

function ref(row: number, column: number): string {
  return `${columnLetter(column)}${row}`;
}

function textCell(cell: string, value: string, style: number): string {
  return `<c r="${cell}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
    value,
  )}</t></is></c>`;
}

function valueCell(cell: string, value: CellValue, style: number): string {
  if (value === null || value === undefined || value === "") {
    return `<c r="${cell}" s="${style}"/>`;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${cell}" s="${style}"><v>${value}</v></c>`;
  }
  return textCell(cell, String(value), style);
}

function rowXml(index: number, cells: string[], height?: number): string {
  const size = height ? ` ht="${height}" customHeight="1"` : "";
  return `<row r="${index}"${size}>${cells.join("")}</row>`;
}

interface BuiltSheet {
  xml: string;
  maxColumn: number;
}

function buildSheet(sheet: XlsxSheet): BuiltSheet {
  const columnCount = Math.max(
    1,
    ...sheet.sections.map((section) => section.columns.length),
    ...(sheet.sections[0] ? [sheet.sections[0].columns.length] : []),
  );
  const widths = new Map<number, number>();
  for (const section of sheet.sections) {
    section.columns.forEach((_, index) => {
      const width = section.widths?.[index] ?? (index === 0 ? 8 : 18);
      widths.set(index, Math.max(widths.get(index) ?? 0, width));
    });
    // O título ocupa toda a largura: a primeira coluna recebe folga para o logotipo.
  }

  const merges: string[] = [];
  const rows: string[] = [];
  let row = 1;

  rows.push(
    rowXml(row, [textCell(ref(row, 0), sheet.title, STYLE.title)], 30),
  );
  if (columnCount > 1) {
    merges.push(`${ref(row, 0)}:${ref(row, columnCount - 1)}`);
  }
  row += 1;

  if (sheet.subtitle) {
    rows.push(rowXml(row, [textCell(ref(row, 0), sheet.subtitle, STYLE.meta)]));
    if (columnCount > 1) {
      merges.push(`${ref(row, 0)}:${ref(row, columnCount - 1)}`);
    }
    row += 1;
  }

  for (const line of sheet.meta ?? []) {
    rows.push(rowXml(row, [textCell(ref(row, 0), line, STYLE.meta)]));
    if (columnCount > 1) {
      merges.push(`${ref(row, 0)}:${ref(row, columnCount - 1)}`);
    }
    row += 1;
  }

  row += 1;

  for (const section of sheet.sections) {
    if (section.heading) {
      rows.push(rowXml(row, [textCell(ref(row, 0), section.heading, STYLE.heading)], 20));
      if (section.columns.length > 1) {
        merges.push(`${ref(row, 0)}:${ref(row, section.columns.length - 1)}`);
      }
      row += 1;
    }

    rows.push(
      rowXml(
        row,
        section.columns.map((label, index) => textCell(ref(row, index), label, STYLE.header)),
        22,
      ),
    );
    row += 1;

    for (const values of section.rows) {
      rows.push(
        rowXml(
          row,
          section.columns.map((_, index) => valueCell(ref(row, index), values[index], STYLE.body)),
        ),
      );
      row += 1;
    }

    if (section.totalRow) {
      rows.push(
        rowXml(
          row,
          section.columns.map((_, index) =>
            valueCell(ref(row, index), section.totalRow?.[index], STYLE.total),
          ),
        ),
      );
      row += 1;
    }

    row += 1;
  }

  const lastRow = Math.max(row - 1, 1);
  const cols = [...widths.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(
      ([index, width]) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${ref(lastRow, columnCount - 1)}"/>
<sheetViews><sheetView showGridLines="0" tabSelected="1" workbookViewId="0"/></sheetViews>
<sheetFormatPr defaultRowHeight="18"/>
<cols>${cols}</cols>
<sheetData>${rows.join("")}</sheetData>
${merges.length ? `<mergeCells count="${merges.length}">${merges.map((item) => `<mergeCell ref="${item}"/>`).join("")}</mergeCells>` : ""}
<pageMargins left="0.4" right="0.4" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<headerFooter><oddFooter>&amp;LRelatório gerado pelo HelpDesk TI&amp;R Página &amp;P de &amp;N</oddFooter></headerFooter>
</worksheet>`;

  return { xml, maxColumn: columnCount };
}

function stylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="6">
<font><sz val="11"/><color rgb="${SLATE_900}"/><name val="Calibri"/></font>
<font><b/><sz val="18"/><color rgb="${SLATE_900}"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="${WHITE}"/><name val="Calibri"/></font>
<font><sz val="10"/><color rgb="${SLATE_500}"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="${SLATE_900}"/><name val="Calibri"/></font>
<font><b/><sz val="12"/><color rgb="${INDIGO}"/><name val="Calibri"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="${INDIGO}"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="${INDIGO_SOFT}"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="${LINE}"/></left><right style="thin"><color rgb="${LINE}"/></right><top style="thin"><color rgb="${LINE}"/></top><bottom style="thin"><color rgb="${LINE}"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
</cellXfs>
</styleSheet>`;
}

function logoBuffer(): Buffer | null {
  try {
    return readFileSync(path.join(process.cwd(), "public", "brand", "dbs-logo.png"));
  } catch {
    return null;
  }
}

function drawingXml(column: number): string {
  const from = Math.max(0, column - 3);
  const to = Math.max(from + 2, column - 1);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<xdr:twoCellAnchor editAs="oneCell">
<xdr:from><xdr:col>${from}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>60000</xdr:rowOff></xdr:from>
<xdr:to><xdr:col>${to}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
<xdr:pic>
<xdr:nvPicPr><xdr:cNvPr id="2" name="Logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>
<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>
<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1219200" cy="394000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>
</xdr:pic>
<xdr:clientData/>
</xdr:twoCellAnchor>
</xdr:wsDr>`;
}

/** Monta o arquivo .xlsx completo. */
export function buildXlsx(sheets: XlsxSheet[]): Buffer {
  const list = sheets.length ? sheets : [{ name: "Relatório", title: "Relatório", sections: [] }];
  const logo = logoBuffer();
  const entries: ZipEntry[] = [];
  const sheetOverrides: string[] = [];
  const workbookRels: string[] = [];
  const sheetTags: string[] = [];

  list.forEach((sheet, index) => {
    const number = index + 1;
    const built = buildSheet(sheet);
    entries.push({ name: `xl/worksheets/sheet${number}.xml`, data: Buffer.from(built.xml, "utf8") });
    sheetOverrides.push(
      `<Override PartName="/xl/worksheets/sheet${number}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    );
    workbookRels.push(
      `<Relationship Id="rId${number}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${number}.xml"/>`,
    );
    const safeName = sheet.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || `Planilha ${number}`;
    sheetTags.push(`<sheet name="${escapeXml(safeName)}" sheetId="${number}" r:id="rId${number}"/>`);

    if (logo && index === 0) {
      entries.push({
        name: `xl/worksheets/_rels/sheet${number}.xml.rels`,
        data: Buffer.from(
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${number}.xml"/></Relationships>`,
          "utf8",
        ),
      });
      entries.push({
        name: `xl/drawings/drawing${number}.xml`,
        data: Buffer.from(drawingXml(built.maxColumn), "utf8"),
      });
      entries.push({
        name: `xl/drawings/_rels/drawing${number}.xml.rels`,
        data: Buffer.from(
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/></Relationships>`,
          "utf8",
        ),
      });
      entries.push({ name: "xl/media/logo.png", data: logo });
      sheetOverrides.push(
        `<Override PartName="/xl/drawings/drawing${number}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`,
      );
    }
  });

  entries.push({
    name: "[Content_Types].xml",
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Default Extension="png" ContentType="image/png"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheetOverrides.join("")}
</Types>`,
      "utf8",
    ),
  });
  entries.push({
    name: "_rels/.rels",
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "utf8",
    ),
  });
  entries.push({
    name: "xl/workbook.xml",
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetTags.join(
        "",
      )}</sheets></workbook>`,
      "utf8",
    ),
  });
  entries.push({
    name: "xl/_rels/workbook.xml.rels",
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${workbookRels.join(
        "",
      )}<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      "utf8",
    ),
  });
  entries.push({ name: "xl/styles.xml", data: Buffer.from(stylesXml(), "utf8") });

  return zip(entries);
}

/** Resposta HTTP do download do .xlsx. */
export function xlsxResponse(buffer: Buffer, filename: string): Response {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}
