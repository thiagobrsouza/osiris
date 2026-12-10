'use client';

import { Plus, Ticket } from 'lucide-react';
import { useState } from 'react';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { CountBadge, StatusBadge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Checkbox, SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { messages } from '@/messages/pt-BR';

// Dados fictícios, só para demonstrar os componentes.
interface SampleRow {
  code: string;
  title: string;
  status: string;
}

const SAMPLE_ROWS: SampleRow[] = [
  { code: 'INC-0001', title: 'Impressora do financeiro sem rede', status: 'Em atendimento' },
  { code: 'INC-0002', title: 'Acesso ao ERP bloqueado', status: 'Aguardando requisitante' },
];

const COLUMNS: Column<SampleRow>[] = [
  {
    key: 'code',
    header: 'Código',
    cell: (r) => <span className="font-mono text-mono-sm">{r.code}</span>,
  },
  { key: 'title', header: 'Título', cell: (r) => r.title },
  {
    key: 'status',
    header: 'Status',
    cell: (r) => <StatusBadge tone="info">{r.status}</StatusBadge>,
  },
];

const SWATCHES = [
  'primary',
  'secondary',
  'secondary-container',
  'surface',
  'surface-lowest',
  'surface-low',
  'surface-container',
  'surface-high',
  'on-surface',
  'on-surface-variant',
  'outline',
  'outline-variant',
  'success',
  'warning',
  'danger',
  'info',
] as const;

const TYPE_SCALE = [
  ['text-display-lg font-headline', 'Display 36'],
  ['text-headline-lg font-headline', 'Headline 24'],
  ['text-headline-md font-headline', 'Headline 20'],
  ['text-title-md font-headline', 'Título 16'],
  ['text-body-lg', 'Corpo 15'],
  ['text-body-md', 'Corpo 14'],
  ['text-body-sm', 'Corpo 12'],
  ['text-label-lg', 'Rótulo 14'],
  ['text-label-sm', 'RÓTULO 11'],
  ['text-mono-sm font-mono', 'INC-0042 · mono 12'],
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      {children}
    </Card>
  );
}

export function DesignCatalog() {
  const toast = useToast();
  const [page, setPage] = useState(1);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-8">
      <PageHeader
        title={messages.design.title}
        description={messages.design.description}
        actions={<ThemeToggle />}
      />

      <Section title="Cores">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SWATCHES.map((name) => (
            <div key={name} className="flex items-center gap-2">
              <span
                className="size-8 shrink-0 rounded-control border border-outline-variant"
                style={{ background: `var(--color-${name})` }}
                aria-hidden
              />
              <code className="font-mono text-mono-sm">{name}</code>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Tipografia">
        <div className="flex flex-col gap-2">
          {TYPE_SCALE.map(([className, label]) => (
            <p key={label} className={className}>
              {label}
            </p>
          ))}
        </div>
      </Section>

      <Section title="Botões">
        <div className="flex flex-wrap items-center gap-3">
          <Button icon={<Plus size={16} aria-hidden />}>Abrir chamado</Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="ghost">Fantasma</Button>
          <Button variant="danger">Excluir</Button>
          <Button loading>Salvando</Button>
          <Button size="sm" variant="secondary" disabled>
            Desabilitado
          </Button>
        </div>
      </Section>

      <Section title="Formulário">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Nome" placeholder="Nome completo" required />
          <TextField label="CNPJ" defaultValue="123" error="CNPJ inválido." />
          <SelectField
            label="Urgência"
            hint="Quanto o problema atrapalha o seu trabalho."
            placeholder="Selecione"
            options={[
              { value: 'LOW', label: 'Baixa' },
              { value: 'MEDIUM', label: 'Média' },
              { value: 'HIGH', label: 'Alta' },
            ]}
          />
          <TextAreaField label="Descrição" rows={3} />
          <Checkbox
            label="Enviar convite por e-mail"
            description="O requisitante define a senha."
          />
        </div>
      </Section>

      <Section title="Selos">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge>Neutro</StatusBadge>
          <StatusBadge tone="primary">Novo</StatusBadge>
          <StatusBadge tone="info">Em atendimento</StatusBadge>
          <StatusBadge tone="warning">Aguardando</StatusBadge>
          <StatusBadge tone="success">Resolvido</StatusBadge>
          <StatusBadge tone="danger">Crítica</StatusBadge>
          <CountBadge value={18} label="18 chamados" />
        </div>
      </Section>

      <Section title="Tabela e paginação">
        <DataTable
          caption="Chamados de exemplo"
          columns={COLUMNS}
          rows={SAMPLE_ROWS}
          getRowKey={(r) => r.code}
          empty={{ description: 'Nenhum chamado.' }}
        />
        <Pagination page={page} pageSize={20} total={45} onPageChange={setPage} />
      </Section>

      <Section title="Estados">
        <div className="grid gap-4 md:grid-cols-3">
          <LoadingState />
          <EmptyState
            description="Abra o primeiro chamado para começar."
            action={<Button icon={<Ticket size={16} aria-hidden />}>Abrir chamado</Button>}
          />
          <ErrorState onRetry={() => undefined} />
        </div>
      </Section>

      <Section title="Modal e avisos">
        <div className="flex flex-wrap gap-3">
          <ConfirmDialog
            trigger={<Button variant="danger">Excluir chamado</Button>}
            title="Excluir chamado?"
            description="Esta ação não pode ser desfeita."
            confirmLabel="Excluir"
            onConfirm={() => toast({ title: 'Chamado excluído', tone: 'success' })}
          />
          <ConfirmDialog
            trigger={<Button variant="secondary">Anonimizar titular</Button>}
            title="Anonimizar titular?"
            description="Os dados pessoais serão substituídos e não poderão ser recuperados."
            confirmLabel="Anonimizar"
            confirmationText="ANONIMIZAR"
            onConfirm={() => toast({ title: 'Titular anonimizado', tone: 'success' })}
          />
          <Button
            variant="secondary"
            onClick={() =>
              toast({ title: 'Falha ao salvar', description: 'Tente de novo.', tone: 'danger' })
            }
          >
            Aviso de erro
          </Button>
        </div>
      </Section>
    </main>
  );
}
