import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ME_QUERY_KEY } from '@/lib/session';
import { lastBody, mockApi, renderWithProviders, sampleUser } from '@/test/utils';
import { nightPreset, OnCallPage, weekendPreset, type Shift } from './on-call-page';

afterEach(() => vi.unstubAllGlobals());

const withPermissions =
  (permissions: string[]) =>
  (c: Parameters<NonNullable<Parameters<typeof renderWithProviders>[1]>>[0]) =>
    c.setQueryData(ME_QUERY_KEY, { user: sampleUser, permissions });

const hour = 3_600_000;
const shift = (over: Partial<Shift>): Shift => ({
  id: 's1',
  startsAt: new Date(Date.now() - 2 * hour).toISOString(),
  endsAt: new Date(Date.now() + 10 * hour).toISOString(),
  notes: 'Ramal 200',
  members: [
    {
      id: 'u1',
      name: 'Mariana Costa',
      email: 'mariana@osiris.test',
      phone: '(11) 98888-0000',
      role: 'ANALYST',
    },
  ],
  ...over,
});

describe('H29: painel de plantão', () => {
  it('atalhos: próxima noite 19h–7h e próximo fim de semana sex 19h–seg 7h', () => {
    const wednesdayNoon = new Date(2026, 11, 9, 12, 0);
    const night = nightPreset(wednesdayNoon);
    expect([night.startsAt.getDate(), night.startsAt.getHours()]).toEqual([9, 19]);
    expect([night.endsAt.getDate(), night.endsAt.getHours()]).toEqual([10, 7]);
    expect(nightPreset(new Date(2026, 11, 9, 20, 0)).startsAt.getDate()).toBe(10);
    const weekend = weekendPreset(wednesdayNoon);
    expect([
      weekend.startsAt.getDay(),
      weekend.startsAt.getDate(),
      weekend.startsAt.getHours(),
    ]).toEqual([5, 11, 19]);
    expect([weekend.endsAt.getDay(), weekend.endsAt.getHours()]).toEqual([1, 7]);
    // Sexta depois das 19h: o próximo fim de semana é o da semana seguinte.
    expect(weekendPreset(new Date(2026, 11, 11, 20, 0)).startsAt.getDate()).toBe(18);
  });

  it('analista vê quem está de plantão agora, sem editar', async () => {
    mockApi({ 'GET /v1/on-call': { body: { now: [shift({})], items: [shift({})] } } });
    renderWithProviders(<OnCallPage />, withPermissions(['oncall:read']));
    const now = await screen.findByRole('region', { name: 'De plantão agora' });
    expect(await within(now).findByText('Mariana Costa')).toBeInTheDocument();
    expect(within(now).getByRole('link', { name: '(11) 98888-0000' })).toHaveAttribute(
      'href',
      'tel:11988880000',
    );
    expect(screen.getByText('Agora')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo plantão' })).not.toBeInTheDocument();
  });

  it('gerente cadastra um plantão com atalho e analistas, com validação', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      'GET /v1/on-call': { body: { now: [], items: [] } },
      'GET /v1/on-call/member-options': {
        body: [
          { id: 'u1', name: 'Mariana Costa', role: 'ANALYST' },
          { id: 'u2', name: 'Rafael Lima', role: 'ANALYST' },
        ],
      },
      'POST /v1/on-call': { status: 201, body: shift({}) },
    });
    renderWithProviders(<OnCallPage />, withPermissions(['oncall:read', 'oncall:manage']));
    expect(await screen.findByText('Ninguém de plantão neste momento.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Novo plantão' }));
    await user.click(screen.getByRole('button', { name: 'Salvar plantão' }));
    expect(screen.getAllByText('Informe data e hora.')).toHaveLength(2);
    expect(screen.getByText('Escolha pelo menos um analista.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Próxima noite (19h–7h)' }));
    await user.click(await screen.findByLabelText('Rafael Lima'));
    await user.type(screen.getByLabelText(/Observações/), 'Ramal 200');
    await user.click(screen.getByRole('button', { name: 'Salvar plantão' }));

    expect(await screen.findByText('Plantão salvo.')).toBeInTheDocument();
    const body = lastBody(fetchMock, 'POST /v1/on-call') as {
      startsAt: string;
      endsAt: string;
      memberIds: string[];
      notes: string;
    };
    expect(body.memberIds).toEqual(['u2']);
    expect(body.notes).toBe('Ramal 200');
    expect(new Date(body.startsAt).getHours()).toBe(19);
    expect(new Date(body.endsAt).getHours()).toBe(7);
  });
});
