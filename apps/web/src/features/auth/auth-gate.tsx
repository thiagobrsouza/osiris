'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { PortalShell } from '@/components/layout/portal-shell';
import { ErrorState, LoadingState } from '@/components/ui/states';
import { apiPost } from '@/lib/api';
import { ME_QUERY_KEY, needsMfaSetup, useMe, type SessionUser } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

/** Para onde mandar o usuário logado que abriu uma rota que não é do seu perfil. */
export function redirectFor(user: SessionUser, pathname: string): string | null {
  if (needsMfaSetup(user) && pathname !== '/profile') return '/profile?mfa=setup';
  const portal = pathname === '/portal' || pathname.startsWith('/portal/');
  if (user.role === 'REQUESTER' && !portal && pathname !== '/profile') return '/portal';
  if (user.role !== 'REQUESTER' && portal) return '/';
  return null;
}

/** Exige sessão; escolhe o shell pelo perfil (interno: barra lateral; requisitante: portal). */
export function AuthGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname() ?? '/';
  const queryClient = useQueryClient();

  const user = me.data?.user;
  const target = user ? redirectFor(user, pathname) : null;

  useEffect(() => {
    if (me.data === null) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (target) router.replace(target);
  }, [me.data, target, pathname, router]);

  const logout = async () => {
    try {
      await apiPost('/v1/auth/logout');
    } finally {
      queryClient.setQueryData(ME_QUERY_KEY, null);
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_QUERY_KEY[0] });
      router.replace('/login');
    }
  };

  if (me.isError) {
    return (
      <ErrorState
        description={messages.common.errorDescription}
        onRetry={() => void me.refetch()}
      />
    );
  }
  if (!user || target) return <LoadingState />;

  if (user.role === 'REQUESTER') {
    return (
      <PortalShell user={user} onLogout={() => void logout()}>
        {children}
      </PortalShell>
    );
  }
  return (
    <AppShell user={user} onLogout={() => void logout()}>
      {children}
    </AppShell>
  );
}
