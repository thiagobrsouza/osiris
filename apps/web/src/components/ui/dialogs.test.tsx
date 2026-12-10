import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';
import { ConfirmDialog } from './confirm-dialog';
import { ToastProvider, useToast } from './toast';

describe('ConfirmDialog', () => {
  it('confirma e fecha', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <ConfirmDialog
        trigger={<Button variant="danger">Excluir</Button>}
        title="Excluir chamado?"
        description="Esta ação não pode ser desfeita."
        confirmLabel="Excluir chamado"
        onConfirm={onConfirm}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Excluir chamado?' });
    expect(dialog).toHaveAccessibleDescription('Esta ação não pode ser desfeita.');
    await userEvent.click(screen.getByRole('button', { name: 'Excluir chamado' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('exige digitar o texto de confirmação', async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        trigger={<Button>Anonimizar</Button>}
        title="Anonimizar titular?"
        description="Irreversível."
        confirmLabel="Anonimizar"
        tone="primary"
        confirmationText="ANONIMIZAR"
        onConfirm={onConfirm}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Anonimizar' }));
    const confirm = screen.getAllByRole('button', { name: 'Anonimizar' }).at(-1)!;
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Para confirmar, digite ANONIMIZAR'), 'ANONIMIZAR');
    expect(confirm).toBeEnabled();
  });

  it('cancelar fecha sem confirmar e limpa o texto', async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        trigger={<Button>Abrir</Button>}
        title="Tem certeza?"
        description="Teste."
        confirmLabel="Sim"
        confirmationText="OK"
        onConfirm={onConfirm}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    await userEvent.type(screen.getByRole('textbox'), 'O');
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onConfirm).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.getByRole('textbox')).toHaveValue('');
  });
});

function ToastTrigger() {
  const toast = useToast();
  return (
    <Button
      onClick={() =>
        toast({ title: 'Cliente salvo', description: 'Dados atualizados.', tone: 'success' })
      }
    >
      Salvar
    </Button>
  );
}

describe('Toast', () => {
  it('mostra o aviso e permite fechar', async () => {
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Cliente salvo')).toBeInTheDocument();
    expect(screen.getByText('Dados atualizados.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByText('Cliente salvo')).not.toBeInTheDocument());
  });

  it('falha com mensagem clara fora do provedor', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<ToastTrigger />)).toThrow(
      'useToast precisa estar dentro de <ToastProvider>.',
    );
  });
});
