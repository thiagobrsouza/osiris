import { Plus } from 'lucide-react';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { SettingsTabs } from '@/components/layout/settings-tabs';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/states';
import { messages } from '@/messages/pt-BR';
import { SAMPLE_ANALYST } from '../sample-users';

/** Pré-visualização do shell interno (só desenvolvimento). */
export default function ShellPreviewPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <AppShell
      user={SAMPLE_ANALYST}
      breadcrumb={[messages.design.title, 'Shell']}
      counts={{ tickets: 18, changes: 4 }}
      headerActions={
        <Button icon={<Plus size={16} aria-hidden />}>{messages.portal.newTicket}</Button>
      }
    >
      <PageHeader
        title="Shell interno"
        description="Barra lateral recolhível (240/72 px), gaveta abaixo de 768 px e cabeçalho com trilha."
      />
      <SettingsTabs role={SAMPLE_ANALYST.role} />
      <Card>
        <CardHeader title="Conteúdo da página" description="Área central com largura máxima." />
        <EmptyState description="As telas dos módulos entram aqui nas próximas fases." />
      </Card>
    </AppShell>
  );
}
