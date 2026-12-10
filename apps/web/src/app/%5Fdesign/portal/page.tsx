import { Plus } from 'lucide-react';
import { notFound } from 'next/navigation';
import { PortalShell } from '@/components/layout/portal-shell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/states';
import { messages } from '@/messages/pt-BR';
import { SAMPLE_REQUESTER } from '../sample-users';

/** Pré-visualização do portal do requisitante (só desenvolvimento). */
export default function PortalPreviewPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <PortalShell
      user={SAMPLE_REQUESTER}
      headerActions={
        <Button icon={<Plus size={16} aria-hidden />}>{messages.portal.newTicket}</Button>
      }
    >
      <PageHeader
        title={messages.portal.myTickets}
        description="Layout do portal, sem barra lateral."
      />
      <Card>
        <EmptyState description="Você ainda não abriu chamados. Use Abrir chamado para começar." />
      </Card>
    </PortalShell>
  );
}
