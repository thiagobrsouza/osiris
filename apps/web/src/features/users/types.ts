import type { Role } from '@/components/layout/navigation';

export type UserStatus = 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' | 'ANONYMIZED';
export type InternalRole = Exclude<Role, 'REQUESTER'>;

export interface InternalUser {
  id: string;
  name: string;
  email: string | null;
  role: InternalRole;
  status: UserStatus;
  allClients: boolean;
  clients: Array<{ id: string; name: string }>;
  mfaEnabled: boolean;
  mfaRequired: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface UsersPage {
  items: InternalUser[];
  page: number;
  pageSize: number;
  total: number;
  totals: { total: number; active: number; pending: number; archived: number };
}

export interface ClientOption {
  id: string;
  name: string;
}

export const INTERNAL_ROLES: readonly InternalRole[] = ['ADMIN', 'MANAGER', 'ANALYST'];

export const STATUS_TONE = {
  PENDING: 'warning',
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  ARCHIVED: 'neutral',
  ANONYMIZED: 'neutral',
} as const;
