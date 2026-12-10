import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination, pageRange } from './pagination';

describe('pageRange', () => {
  it('calcula intervalo e total de páginas', () => {
    expect(pageRange(2, 20, 45)).toEqual({ pages: 3, current: 2, from: 21, to: 40 });
    expect(pageRange(9, 20, 45)).toEqual({ pages: 3, current: 3, from: 41, to: 45 });
    expect(pageRange(1, 20, 0)).toEqual({ pages: 1, current: 1, from: 0, to: 0 });
  });
});

describe('Pagination', () => {
  it('navega e desabilita nas pontas', async () => {
    const onPageChange = vi.fn();
    render(<Pagination page={1} pageSize={20} total={45} onPageChange={onPageChange} />);
    expect(screen.getByText('Mostrando 1–20 de 45')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('volta uma página e informa lista vazia', async () => {
    const onPageChange = vi.fn();
    const { rerender } = render(
      <Pagination page={3} pageSize={20} total={45} onPageChange={onPageChange} />,
    );
    expect(screen.getByRole('button', { name: 'Próxima página' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Página anterior' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
    rerender(<Pagination page={1} pageSize={20} total={0} onPageChange={onPageChange} />);
    expect(screen.getByText('Nenhum registro')).toBeInTheDocument();
  });
});
