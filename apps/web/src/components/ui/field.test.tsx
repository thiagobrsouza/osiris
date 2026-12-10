import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Checkbox, SelectField, TextAreaField, TextField } from './field';

describe('campos de formulário', () => {
  it('liga rótulo, dica e obrigatoriedade', () => {
    render(<TextField label="E-mail" hint="Use o e-mail corporativo" required />);
    const input = screen.getByLabelText(/E-mail/);
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('Use o e-mail corporativo');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('mostra o erro no lugar da dica e marca o campo como inválido', () => {
    render(<TextField label="CNPJ" hint="Somente números" error="CNPJ inválido" />);
    const input = screen.getByLabelText('CNPJ');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('CNPJ inválido');
    expect(screen.queryByText('Somente números')).not.toBeInTheDocument();
  });

  it('área de texto e seleção seguem o mesmo padrão', () => {
    render(
      <>
        <TextAreaField label="Descrição" error="Obrigatório" />
        <SelectField
          label="Urgência"
          placeholder="Selecione"
          hint="Impacto no seu trabalho"
          options={[
            { value: 'LOW', label: 'Baixa' },
            { value: 'HIGH', label: 'Alta' },
          ]}
        />
      </>,
    );
    expect(screen.getByLabelText('Descrição')).toHaveAttribute('aria-invalid', 'true');
    const select = screen.getByLabelText('Urgência');
    expect(select).toHaveAccessibleDescription('Impacto no seu trabalho');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Selecione',
      'Baixa',
      'Alta',
    ]);
  });

  it('caixa de marcação com descrição', () => {
    render(<Checkbox label="Enviar convite" description="O requisitante recebe um e-mail" />);
    expect(screen.getByRole('checkbox', { name: 'Enviar convite' })).toHaveAccessibleDescription(
      'O requisitante recebe um e-mail',
    );
  });
});
