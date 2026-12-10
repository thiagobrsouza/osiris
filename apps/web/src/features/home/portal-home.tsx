'use client';

import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/states';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

/** Portal do requisitante (meus chamados: T032). */
export function PortalHome() {
  const { data } = useMe();
  return (
    <>
      <PageHeader title={messages.portal.welcome(data?.user.name ?? '')} />
      <Card>
        <EmptyState
          title={messages.portal.myTickets}
          description={messages.portal.emptyDescription}
        />
      </Card>
    </>
  );
}
