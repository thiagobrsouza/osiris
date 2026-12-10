'use client';

import { Eye, LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/cn';
import { messages } from '@/messages/pt-BR';
import { PORTAL_ITEMS, isActive } from './navigation';
import { ThemeToggle } from './theme-toggle';
import { UserBadge, type ShellUser } from './user-badge';

export interface PortalShellProps {
  user: ShellUser;
  headerActions?: ReactNode;
  onLogout?: () => void;
  children: ReactNode;
}

/** Estrutura do portal do requisitante: barra superior, sem barra lateral (spec 03). */
export function PortalShell({ user, headerActions, onLogout, children }: PortalShellProps) {
  const pathname = usePathname() ?? '/portal';
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-control focus:bg-surface-lowest focus:px-3 focus:py-2"
      >
        {messages.layout.skipToContent}
      </a>
      <header className="sticky top-0 z-20 border-b border-outline-variant bg-surface-lowest/95 backdrop-blur dark:bg-surface-low/95">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:h-16 sm:flex-nowrap sm:py-0 md:px-6">
          <Link
            href="/portal"
            className="flex items-center gap-2 rounded-control"
            title={messages.app.name}
          >
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-control bg-primary text-on-primary">
              <Eye size={20} aria-hidden />
            </span>
            <span className="hidden font-headline text-headline-md text-on-surface sm:inline">
              {messages.app.name}
            </span>
          </Link>
          {/* Abaixo de 640 px a navegação desce para uma segunda linha. */}
          <nav
            aria-label={messages.layout.portalNavigation}
            className="order-last w-full overflow-x-auto sm:order-none sm:w-auto sm:flex-1"
          >
            <ul className="flex items-center gap-1">
              {PORTAL_ITEMS.map((item) => {
                const active = isActive(item.href, pathname);
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'inline-flex rounded-control px-3 py-2 text-label-lg whitespace-nowrap transition-colors duration-150',
                        active
                          ? 'bg-secondary-container text-on-secondary-container'
                          : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface',
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            {headerActions}
            <span className="hidden md:block">
              <UserBadge user={user} />
            </span>
            {onLogout && (
              <IconButton label={messages.layout.logout} onClick={onLogout}>
                <LogOut size={18} aria-hidden />
              </IconButton>
            )}
          </div>
        </div>
      </header>
      <main id="conteudo" className="flex-1">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 md:px-6 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
