import { describe, expect, it } from 'vitest';
import { normalizeHeader, parseCsv, readTable } from './spreadsheet';

const columns = { name: ['nome'], email: ['e_mail', 'email'] };

describe('leitura de planilhas (H31)', () => {
  it('CSV com ; ou , , aspas, quebra de linha entre aspas e cabeçalhos com acento', async () => {
    expect(parseCsv('a;b\n"x;1";"di""z"\r\n')).toEqual([
      ['a', 'b'],
      ['x;1', 'di"z'],
    ]);
    expect(parseCsv('a,b\n"linha\nnova",2')).toEqual([
      ['a', 'b'],
      ['linha\nnova', '2'],
    ]);
    expect(normalizeHeader(' E-mail ')).toBe('e_mail');
    expect(normalizeHeader('CNPJ do Cliente')).toBe('cnpj_do_cliente');

    // Windows-1252 (Excel brasileiro) e linhas vazias ignoradas.
    const latin1 = Buffer.from('Nome;E-mail\nJoão;joao@x.test\n;\n', 'latin1');
    expect(await readTable(latin1, 'lista.CSV', columns, ['name'])).toEqual([
      { line: 2, values: { name: 'João', email: 'joao@x.test' } },
    ]);
  });

  it('recusa formato, arquivo vazio, coluna obrigatória ausente e excesso de linhas', async () => {
    await expect(readTable(Buffer.from('x'), 'lista.txt', columns, [])).rejects.toThrow(
      '.csv ou .xlsx',
    );
    await expect(readTable(Buffer.from('\n\n'), 'a.csv', columns, [])).rejects.toThrow('vazio');
    await expect(readTable(Buffer.from('nome\n'), 'a.csv', columns, ['name'])).rejects.toThrow(
      'Nenhuma linha',
    );
    await expect(readTable(Buffer.from('nome\nA'), 'a.csv', columns, ['email'])).rejects.toThrow(
      'Faltam colunas obrigatórias no cabeçalho: e_mail.',
    );
    const big = `nome\n${'A\n'.repeat(1001)}`;
    await expect(readTable(Buffer.from(big), 'a.csv', columns, [])).rejects.toThrow(
      'Até 1000 linhas',
    );
    await expect(readTable(Buffer.from('não é xlsx'), 'a.xlsx', columns, [])).rejects.toThrow(
      'Não foi possível ler a planilha',
    );
  });
});
