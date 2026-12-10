import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button, buttonClasses } from './button';
import { IconButton } from './icon-button';

describe('Button', () => {
  it('dispara o clique e usa type=button por padrão', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Salvar</Button>);
    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('em carregamento fica ocupado e bloqueia cliques', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Salvar
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('aplica a variante perigo', () => {
    expect(buttonClasses('danger', 'sm')).toContain('bg-danger');
    expect(buttonClasses()).toContain('bg-primary');
  });
});

describe('IconButton', () => {
  it('tem nome acessível e dica', () => {
    render(
      <IconButton label="Fechar" variant="outline">
        x
      </IconButton>,
    );
    const button = screen.getByRole('button', { name: 'Fechar' });
    expect(button).toHaveAttribute('title', 'Fechar');
  });
});
