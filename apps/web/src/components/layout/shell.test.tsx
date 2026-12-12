import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell, SIDEBAR_STORAGE_KEY } from './app-shell';
import { PortalShell } from './portal-shell';
import { SettingsTabs } from './settings-tabs';
import { ThemeToggle } from './theme-toggle';
import type { ShellUser } from './user-badge';

const pathname = vi.hoisted(() => ({ value: '/tickets' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

const analyst: ShellUser = { name: 'Mariana Costa', email: 'm@exemplo.test', role: 'ANALYST' };
const requester: ShellUser = { name: 'Beatriz Lemos', email: 'b@exemplo.test', role: 'REQUESTER' };

function mockMatchMedia(dark: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation(() => ({
      matches: dark,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => mockMatchMedia(false));

afterEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  vi.unstubAllGlobals();
  pathname.value = '/tickets';
});

describe('AppShell', () => {
  it('marca o módulo atual, mostra contadores, trilha e usuário', () => {
    render(
      <AppShell user={analyst} breadcrumb={['Chamados', 'INC-0042']} counts={{ tickets: 18 }}>
        <p>conteúdo</p>
      </AppShell>,
    );
    const modules = screen.getByRole('navigation', { name: 'Módulos do sistema' });
    expect(within(modules).getByRole('link', { name: /Chamados/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(modules).getByRole('link', { name: /Dashboard/ })).not.toHaveAttribute(
      'aria-current',
    );
    expect(screen.getByLabelText('18 chamados')).toBeInTheDocument();
    const crumbs = screen.getByRole('navigation', { name: 'Você está em' });
    expect(within(crumbs).getByText('INC-0042')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Mariana Costa')).toBeInTheDocument();
    expect(screen.getByText('Analista')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent('conteúdo');
  });

  it('recolhe e expande a barra lateral, lembrando a escolha', async () => {
    render(<AppShell user={analyst}>x</AppShell>);
    const sidebar = screen.getByRole('complementary', { name: 'Navegação principal' });
    expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Minimizar menu lateral' }));
    expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'Expandir menu lateral' }));
    expect(sidebar).toHaveAttribute('data-collapsed', 'false');
  });

  it('restaura a barra recolhida salva', () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true');
    render(<AppShell user={analyst}>x</AppShell>);
    expect(screen.getByRole('complementary')).toHaveAttribute('data-collapsed', 'true');
  });

  it('abre a gaveta no celular e fecha com Esc ou ao navegar', async () => {
    render(<AppShell user={analyst}>x</AppShell>);
    const open = screen.getByRole('button', { name: 'Abrir menu' });
    await userEvent.click(open);
    expect(open).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    expect(open).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(open);
    await userEvent.click(screen.getByRole('button', { name: 'Fechar menu' }));
    expect(open).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(open);
    await userEvent.click(
      within(screen.getByRole('navigation', { name: 'Módulos do sistema' })).getByRole('link', {
        name: /Ativos/,
      }),
    );
    expect(open).toHaveAttribute('aria-expanded', 'false');
  });

  it('funciona sem armazenamento disponível', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    render(<AppShell user={analyst}>x</AppShell>);
    await userEvent.click(screen.getByRole('button', { name: 'Minimizar menu lateral' }));
    expect(screen.getByRole('complementary')).toHaveAttribute('data-collapsed', 'true');
    vi.restoreAllMocks();
  });
});

describe('SettingsTabs', () => {
  it('mostra só as abas do perfil e marca a atual', () => {
    pathname.value = '/settings/tickets';
    render(<SettingsTabs role="MANAGER" />);
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Definições de alerta',
      'Definições de tickets',
      'Relatórios',
      'Meu perfil',
    ]);
    expect(screen.getByRole('link', { name: 'Definições de tickets' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('PortalShell', () => {
  it('mostra a navegação do portal sem barra lateral', () => {
    pathname.value = '/portal';
    render(<PortalShell user={requester}>meus chamados</PortalShell>);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meus chamados' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('Requisitante')).toBeInTheDocument();
  });
});

describe('ThemeToggle', () => {
  it('alterna e salva o tema', async () => {
    render(<ThemeToggle />);
    await userEvent.click(screen.getByRole('button', { name: 'Alternar tema claro e escuro' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('osiris-theme')).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Alternar tema claro e escuro' }));
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('começa no tema do sistema', async () => {
    mockMatchMedia(true);
    render(<ThemeToggle />);
    await userEvent.click(screen.getByRole('button', { name: 'Alternar tema claro e escuro' }));
    expect(localStorage.getItem('osiris-theme')).toBe('light');
  });
});
