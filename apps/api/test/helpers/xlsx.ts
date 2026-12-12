import { buildXlsx as build } from '../../src/common/spreadsheet/xlsx';

/** XLSX de uma aba para os testes de importação. */
export function buildXlsx(rows: (string | number)[][]): Buffer {
  return build([{ name: 'Planilha1', rows }]);
}
