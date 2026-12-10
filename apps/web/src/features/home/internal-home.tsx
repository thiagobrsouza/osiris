'use client';

import { Card, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { HelloStatus } from '@/features/system/hello-status';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';

/** Tela inicial interna (o dashboard T5 chega com o módulo de chamados). */
export function InternalHome() {
  const { data } = useMe();
  return (
    <>
      <PageHeader
        title={messages.home.welcome(data?.user.name ?? '')}
        description={messages.home.internalDescription}
      />
      <Card>
        <CardHeader title={messages.home.systemStatus} />
        <HelloStatus />
      </Card>
    </>
  );
}
