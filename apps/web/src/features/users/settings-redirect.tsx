'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LoadingState } from '@/components/ui/states';
import { useMe } from '@/lib/session';

/** /settings abre a primeira aba disponível para o perfil. */
export function SettingsRedirect() {
  const { data } = useMe();
  const router = useRouter();
  useEffect(() => {
    if (data)
      router.replace(
        data.user.role === 'ADMIN'
          ? '/settings/users'
          : data.user.role === 'MANAGER'
            ? '/settings/tickets'
            : '/profile',
      );
  }, [data, router]);
  return <LoadingState />;
}
