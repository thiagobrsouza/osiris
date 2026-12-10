import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Column } from './data-table';

interface Row {
  id: string;
  name: string;
  total: number;
}

const columns: Column<Row>[] = [
  { key: 'name', header: 'Nome', cell: (r) => r.name },
  { key: 'total', header: 'Total', cell: (r) => r.total, align: 'right' },
];

const base = {
  caption: 'Clientes',
  columns,
  getRowKey: (r: Row) => r.id,
  empty: { description: 'Cadastre o primeiro cliente.' },
};

describe('DataTable', () => {
  it('mostra carregando', () => {
    render(<DataTable {...base} rows={undefined} />);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
  });

  it('mostra vazio com orientação', () => {
    render(<DataTable {...base} rows={[]} />);
    expect(screen.getByText('Cadastre o primeiro cliente.')).toBeInTheDocument();
  });

  it('mostra erro com nova tentativa', async () => {
    const onRetry = vi.fn();
    render(<DataTable {...base} rows={[]} error="Falha ao buscar" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao buscar');
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('mostra as linhas e permite clicar', async () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        {...base}
        rows={[
          { id: '1', name: 'Construtora Horizonte', total: 3 },
          { id: '2', name: 'Clínica Vida Plena', total: 2 },
        ]}
        onRowClick={onRowClick}
      />,
    );
    const table = screen.getByRole('table', { name: 'Clientes' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    await userEvent.click(screen.getByText('Clínica Vida Plena'));
    expect(onRowClick).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }));
  });
});
