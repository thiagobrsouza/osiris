import {
  BookOpen,
  Building2,
  KeyRound,
  LayoutDashboard,
  Monitor,
  PhoneCall,
  RefreshCcw,
  Settings,
  Ticket,
  type LucideIcon,
} from 'lucide-react';
import { messages } from '@/messages/pt-BR';

export type Role = 'ADMIN' | 'MANAGER' | 'ANALYST' | 'REQUESTER';
export type InternalRole = Exclude<Role, 'REQUESTER'>;

export interface NavItem {
  key: string;
  href: string;
  label: string;
  icon?: LucideIcon;
  roles: readonly Role[];
}

const INTERNAL: readonly InternalRole[] = ['ADMIN', 'MANAGER', 'ANALYST'];

/** Barra lateral dos usuários internos (spec 03 e mapa de telas). */
export const SIDEBAR_ITEMS: readonly NavItem[] = [
  {
    key: 'dashboard',
    href: '/',
    label: messages.nav.dashboard,
    icon: LayoutDashboard,
    roles: INTERNAL,
  },
  { key: 'tickets', href: '/tickets', label: messages.nav.tickets, icon: Ticket, roles: INTERNAL },
  { key: 'assets', href: '/assets', label: messages.nav.assets, icon: Monitor, roles: INTERNAL },
  {
    key: 'licenses',
    href: '/licenses',
    label: messages.nav.licenses,
    icon: KeyRound,
    roles: INTERNAL,
  },
  {
    key: 'changes',
    href: '/changes',
    label: messages.nav.changes,
    icon: RefreshCcw,
    roles: INTERNAL,
  },
  {
    key: 'clients',
    href: '/clients',
    label: messages.nav.clients,
    icon: Building2,
    roles: INTERNAL,
  },
  { key: 'kb', href: '/kb', label: messages.nav.knowledgeBase, icon: BookOpen, roles: INTERNAL },
  {
    key: 'on-call',
    href: '/on-call',
    label: messages.nav.onCall,
    icon: PhoneCall,
    roles: INTERNAL,
  },
];

export const SETTINGS_ITEM: NavItem = {
  key: 'settings',
  href: '/settings',
  label: messages.nav.settings,
  icon: Settings,
  roles: INTERNAL,
};

/** Abas de Configurações conforme a matriz de permissões (spec 02). */
export const SETTINGS_TABS: readonly NavItem[] = [
  { key: 'users', href: '/settings/users', label: messages.settingsTabs.users, roles: ['ADMIN'] },
  {
    key: 'email',
    href: '/settings/email',
    label: messages.settingsTabs.alerts,
    roles: ['ADMIN', 'MANAGER'],
  },
  {
    key: 'tickets',
    href: '/settings/tickets',
    label: messages.settingsTabs.tickets,
    roles: ['ADMIN', 'MANAGER'],
  },
  {
    key: 'security',
    href: '/settings/security',
    label: messages.settingsTabs.security,
    roles: ['ADMIN'],
  },
  {
    key: 'api-tokens',
    href: '/settings/api-tokens',
    label: messages.settingsTabs.apiTokens,
    roles: ['ADMIN'],
  },
  {
    key: 'reports',
    href: '/settings/reports',
    label: messages.settingsTabs.reports,
    roles: INTERNAL,
  },
  { key: 'audit', href: '/settings/audit', label: messages.settingsTabs.audit, roles: ['ADMIN'] },
  { key: 'profile', href: '/profile', label: messages.settingsTabs.profile, roles: INTERNAL },
];

/** Navegação do portal do requisitante (sem barra lateral). */
export const PORTAL_ITEMS: readonly NavItem[] = [
  { key: 'my-tickets', href: '/portal', label: messages.portal.myTickets, roles: ['REQUESTER'] },
  { key: 'profile', href: '/profile', label: messages.portal.profile, roles: ['REQUESTER'] },
];

export function itemsFor(items: readonly NavItem[], role: Role): NavItem[] {
  return items.filter((item) => item.roles.includes(role));
}

/** Item ativo: igualdade para "/" e prefixo de segmento para os demais. */
export function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Iniciais para o avatar ("Mariana Costa" → "MC"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]!.charAt(0);
  const last = parts.length > 1 ? parts.at(-1)!.charAt(0) : '';
  return (first + last).toUpperCase();
}
