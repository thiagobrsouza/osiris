'use client';

import { Eye, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { CountBadge } from '@/components/ui/badge';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/cn';
import { messages } from '@/messages/pt-BR';
import { SETTINGS_ITEM, SIDEBAR_ITEMS, isActive, itemsFor, type NavItem } from './navigation';
import { ThemeToggle } from './theme-toggle';
import { UserBadge, type ShellUser } from './user-badge';

export const SIDEBAR_STORAGE_KEY = 'osiris-sidebar-collapsed';

export interface AppShellProps {
  user: ShellUser;
  /** Trilha exibida no cabeçalho, ex.: ["Chamados", "INC-0042"]. */
  breadcrumb?: readonly string[];
  /** Ação principal do cabeçalho (ex.: "Abrir chamado"). */
  headerActions?: ReactNode;
  /** Contadores ao lado dos itens (chave do item → quantidade). */
  counts?: Partial<Record<string, number>>;
  /** Encerrar a sessão (botão "Sair" no rodapé da barra). */
  onLogout?: () => void;
  children: ReactNode;
}

function NavLink({
  item,
  pathname,
  collapsed,
  count,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  collapsed: boolean;
  count?: number;
  onNavigate: () => void;
}) {
  const active = isActive(item.href, pathname);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      title={item.label}
      aria-current={active ? 'page' : undefined}
      onClick={onNavigate}
      className={cn(
        'flex h-10 items-center justify-between gap-2 rounded-control px-3 text-label-lg transition-colors duration-150',
        active
          ? 'bg-secondary-container text-on-secondary-container'
          : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface',
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        {Icon && <Icon size={20} className="shrink-0" aria-hidden />}
        <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
      </span>
      {count !== undefined && count > 0 && !collapsed && (
        <CountBadge value={count} label={`${count} ${item.label.toLowerCase()}`} />
      )}
    </Link>
  );
}

/** Estrutura das telas internas: barra lateral recolhível (240/72 px) e gaveta abaixo de 768 px. */
export function AppShell({
  user,
  breadcrumb = [],
  headerActions,
  counts = {},
  onLogout,
  children,
}: AppShellProps) {
  const pathname = usePathname() ?? '/';
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      // Restaura a preferência salva (só existe no navegador).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true');
    } catch {
      // sem armazenamento: começa expandida
    }
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // preferência vale só nesta visita
    }
  };

  const closeDrawer = () => setDrawerOpen(false);
  const items = itemsFor(SIDEBAR_ITEMS, user.role);
  // Na gaveta (celular) a barra aparece sempre expandida.
  const compact = collapsed && !drawerOpen;
  const t = messages.layout;

  return (
    <div className="flex min-h-screen bg-background">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-control focus:bg-surface-lowest focus:px-3 focus:py-2"
      >
        {t.skipToContent}
      </a>

      {drawerOpen && (
        <div className="fixed inset-0 z-30 bg-scrim md:hidden" onClick={closeDrawer} aria-hidden />
      )}

      <aside
        aria-label={t.mainNavigation}
        data-collapsed={compact}
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col justify-between border-r border-outline-variant bg-surface-lowest',
          'transition-[transform,width] duration-200 ease-surface dark:bg-surface-low',
          'md:sticky md:top-0 md:h-screen md:translate-x-0',
          drawerOpen ? 'translate-x-0' : '-translate-x-full',
          compact && 'md:w-[72px]',
        )}
      >
        <div className="flex flex-col gap-6 p-4">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2 rounded-control"
              title={messages.app.name}
            >
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-on-primary">
                <Eye size={20} aria-hidden />
              </span>
              <span
                className={compact ? 'sr-only' : 'font-headline text-headline-md text-on-surface'}
              >
                {messages.app.name}
              </span>
            </Link>
            {!compact && (
              <span className="hidden md:block">
                <IconButton label={t.collapseMenu} onClick={toggleCollapsed} aria-expanded>
                  <PanelLeftClose size={20} aria-hidden />
                </IconButton>
              </span>
            )}
            <span className="md:hidden">
              <IconButton label={t.closeMenu} onClick={closeDrawer}>
                <X size={20} aria-hidden />
              </IconButton>
            </span>
          </div>

          {compact && (
            <span className="hidden justify-center md:flex">
              <IconButton label={t.expandMenu} onClick={toggleCollapsed} aria-expanded={false}>
                <PanelLeftOpen size={20} aria-hidden />
              </IconButton>
            </span>
          )}

          <nav aria-label={t.modules} className="flex flex-col gap-1">
            {items.map((item) => (
              <NavLink
                key={item.key}
                item={item}
                pathname={pathname}
                collapsed={compact}
                count={counts[item.key]}
                onNavigate={closeDrawer}
              />
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-2 border-t border-outline-variant p-4">
          <NavLink
            item={SETTINGS_ITEM}
            pathname={pathname}
            collapsed={compact}
            onNavigate={closeDrawer}
          />
          <div className={cn('flex items-center justify-between gap-1', compact && 'flex-col')}>
            <UserBadge user={user} compact={compact} />
            {onLogout && (
              <IconButton label={t.logout} onClick={onLogout}>
                <LogOut size={18} aria-hidden />
              </IconButton>
            )}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-outline-variant bg-surface-lowest/95 backdrop-blur dark:bg-surface-low/95">
          <div className="flex h-16 items-center justify-between gap-3 px-4 md:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <span className="md:hidden">
                <IconButton
                  label={t.openMenu}
                  onClick={() => setDrawerOpen(true)}
                  aria-expanded={drawerOpen}
                >
                  <Menu size={20} aria-hidden />
                </IconButton>
              </span>
              <nav aria-label={t.breadcrumb} className="min-w-0">
                <ol className="flex min-w-0 items-center gap-2 text-label-lg">
                  <li className="text-on-surface-variant">{messages.app.name}</li>
                  {breadcrumb.map((crumb, index) => (
                    <li key={`${crumb}-${index}`} className="flex min-w-0 items-center gap-2">
                      <span className="text-on-surface-variant" aria-hidden>
                        /
                      </span>
                      <span
                        className="truncate text-on-surface"
                        aria-current={index === breadcrumb.length - 1 ? 'page' : undefined}
                      >
                        {crumb}
                      </span>
                    </li>
                  ))}
                </ol>
              </nav>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />
              {headerActions}
            </div>
          </div>
        </header>

        <main id="conteudo" className="flex-1">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 md:px-6 lg:px-8 lg:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
