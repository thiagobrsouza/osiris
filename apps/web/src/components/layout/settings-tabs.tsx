'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { messages } from '@/messages/pt-BR';
import { SETTINGS_TABS, isActive, itemsFor, type Role } from './navigation';

/** Abas de Configurações, filtradas pelo perfil (spec 02, matriz de permissões). */
export function SettingsTabs({ role }: { role: Role }) {
  const pathname = usePathname() ?? '';
  return (
    <nav
      aria-label={messages.layout.settingsTabs}
      className="flex w-fit max-w-full flex-wrap items-center gap-1 rounded-control border border-outline-variant bg-surface-low p-1"
    >
      {itemsFor(SETTINGS_TABS, role).map((tab) => {
        const active = isActive(tab.href, pathname);
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-sm px-3 py-1.5 text-label-lg whitespace-nowrap transition-colors duration-150',
              active
                ? 'bg-surface-lowest text-on-surface shadow-sm dark:bg-surface-high'
                : 'text-on-surface-variant hover:text-on-surface',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
