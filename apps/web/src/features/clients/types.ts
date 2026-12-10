export interface ClientView {
  id: string;
  name: string;
  cnpj: string;
  address: string | null;
  notes: string | null;
  extraInfo: Array<{ key: string; value: string }>;
  archivedAt: string | null;
  createdAt: string;
  requesterCount: number;
}

export interface ClientsPage {
  items: ClientView[];
  page: number;
  pageSize: number;
  total: number;
  totals: { active: number; archived: number };
}

export type RequesterStatus = 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'ANONYMIZED';

export interface RequesterView {
  id: string;
  clientId: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: RequesterStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface RequestersPage {
  items: RequesterView[];
  page: number;
  pageSize: number;
  total: number;
  totals: { current: number; inactive: number };
}

export const CLIENTS_QUERY_KEY = ['clients'] as const;

/** 12345678000190 → 12.345.678/0001-90 */
export function formatCnpj(value: string): string {
  const d = value.replace(/\D/g, '');
  if (d.length !== 14) return value;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** Máscara enquanto digita (até 14 números). */
export function maskCnpj(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}
