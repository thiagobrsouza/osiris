import { readSheet } from 'read-excel-file/node';

/** Uma linha da planilha: número da linha no arquivo (cabeçalho = 1) e valores por coluna conhecida. */
export interface SheetRow {
  line: number;
  values: Record<string, string>;
}

export class SpreadsheetError extends Error {}

export const IMPORT_MAX_ROWS = 1000;
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** "E-mail", "CNPJ do cliente" → "e_mail", "cnpj_do_cliente". */
export function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/** UTF-8 (com ou sem BOM); se não for UTF-8 válido, Windows-1252 (CSV salvo pelo Excel). */
function decode(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

/** CSV (RFC 4180): aspas, aspas duplicadas e quebras de linha dentro de aspas. Separador `;` ou `,`. */
export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

async function readCells(buffer: Buffer, filename: string): Promise<string[][]> {
  const extension = filename.toLowerCase().split('.').pop();
  if (extension === 'csv') return parseCsv(decode(buffer));
  if (extension === 'xlsx') {
    try {
      const data = await readSheet(buffer);
      return data.map((row) => row.map(cellText));
    } catch {
      throw new SpreadsheetError(
        'Não foi possível ler a planilha. Salve como .xlsx ou .csv e tente de novo.',
      );
    }
  }
  throw new SpreadsheetError('Formato não aceito. Envie um arquivo .csv ou .xlsx.');
}

/**
 * Lê a primeira aba (XLSX) ou o CSV e devolve as linhas com as colunas reconhecidas.
 * `columns` mapeia o nome interno para os cabeçalhos aceitos (já normalizados).
 */
export async function readTable(
  buffer: Buffer,
  filename: string,
  columns: Record<string, readonly string[]>,
  required: readonly string[],
): Promise<SheetRow[]> {
  const cells = await readCells(buffer, filename);
  const headerIndex = cells.findIndex((row) => row.some((c) => c.trim() !== ''));
  if (headerIndex < 0) throw new SpreadsheetError('O arquivo está vazio.');
  const header = cells[headerIndex]!.map(normalizeHeader);
  const positions: Record<string, number> = {};
  for (const [name, aliases] of Object.entries(columns)) {
    const index = header.findIndex((h) => aliases.includes(h));
    if (index >= 0) positions[name] = index;
  }
  const missing = required.filter((name) => positions[name] === undefined);
  if (missing.length > 0) {
    const names = missing.map((name) => columns[name]![0]).join(', ');
    throw new SpreadsheetError(`Faltam colunas obrigatórias no cabeçalho: ${names}.`);
  }
  const rows: SheetRow[] = [];
  cells.forEach((row, index) => {
    if (index <= headerIndex || row.every((c) => c.trim() === '')) return;
    const values: Record<string, string> = {};
    for (const [name, position] of Object.entries(positions))
      values[name] = (row[position] ?? '').trim();
    rows.push({ line: index + 1, values });
  });
  if (rows.length === 0) throw new SpreadsheetError('Nenhuma linha de dados abaixo do cabeçalho.');
  if (rows.length > IMPORT_MAX_ROWS) {
    throw new SpreadsheetError(
      `Até ${IMPORT_MAX_ROWS} linhas por arquivo (este tem ${rows.length}). Divida em partes.`,
    );
  }
  return rows;
}
