import readXlsxFile from 'read-excel-file/node';
import { describe, expect, it } from 'vitest';
import { buildXlsx, columnName } from './xlsx';

describe('gerador de XLSX', () => {
  it('gera abas legíveis pelo Excel, com texto, números, vazios e nomes de aba válidos', async () => {
    const file = buildXlsx([
      {
        name: 'Resumo',
        rows: [
          ['Chamados', 12],
          ['Fórmula?', '=SOMA(A1:A2)'],
          [null, 'x <&> "y"'],
        ],
      },
      { name: 'Por cliente: [teste]/2026 com um nome bem comprido demais', rows: [['a']] },
      { name: 'Resumo', rows: [] },
    ]);
    const sheets = await readXlsxFile(file);
    expect(sheets.map((s) => s.sheet)).toEqual([
      'Resumo',
      'Por cliente   teste  2026 com u',
      'Resumo 2',
    ]);
    expect(sheets[0]!.data).toEqual([
      ['Chamados', 12],
      ['Fórmula?', '=SOMA(A1:A2)'],
      [null, 'x <&> "y"'],
    ]);
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });
});
