'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role } from '@/components/layout/navigation';
import { ApiError, apiGet } from './api';

export interface SessionUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  status: string;
  clientId: string | null;
  allClients: boolean;
  mfaEnabled: boolean;
  mfaRequired: boolean;
}

export interface Me {
  user: SessionUser;
  permissions: string[];
}

export const ME_QUERY_KEY = ['auth', 'me'] as const;

async function fetchMe(): Promise<Me | null> {
  try {
    return await apiGet<Me>('/v1/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/** Sessão atual. `null` = não está logado (401). */
export function useMe() {
  return useQuery<Me | null>({
    queryKey: ME_QUERY_KEY,
    queryFn: fetchMe,
    staleTime: 60_000,
    retry: false,
  });
}

/**
 * Busca a sessão de novo e só então resolve (mesmo sem tela observando a consulta),
 * para a próxima rota não ver um valor antigo (ex.: `null` deixado pelo logout).
 */
export function useRefreshMe() {
  const client = useQueryClient();
  return () => client.fetchQuery({ queryKey: ME_QUERY_KEY, queryFn: fetchMe, staleTime: 0 });
}

/** Precisa configurar o MFA antes de usar o sistema (H04). */
export function needsMfaSetup(user: SessionUser): boolean {
  return user.role !== 'REQUESTER' && user.mfaRequired && !user.mfaEnabled;
}

/** Tela inicial do perfil (H01). */
export function homeFor(user: SessionUser): string {
  if (needsMfaSetup(user)) return '/profile?mfa=setup';
  return user.role === 'REQUESTER' ? '/portal' : '/';
}

/** Aceita só caminhos internos no ?next= (evita redirecionar para outro site). */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return null;
  return next;
}
