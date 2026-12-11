'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SettingsTabs } from '@/components/layout/settings-tabs';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SelectField, TextField } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState } from '@/components/ui/states';
import { apiGet } from '@/lib/api';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { INTERNAL_ROLES, STATUS_TONE, type InternalUser, type UsersPage as Page } from './types';
import { USERS_QUERY_KEY, UserFormDialog } from './user-form-dialog';

const t = messages.users;
const PAGE_SIZE = 20;

function clientsLabel(user: InternalUser): string {
  if (user.allClients) return t.allClients;
  if (user.clients.length === 0) return t.noClients;
  if (user.clients.length <= 2) return user.clients.map((c) => c.name).join(', ');
  return t.clientsCount(user.clients.length);
}

/** Configurações › Usuários (H05, só admin). */
export function UsersPage() {
  const me = useMe();
  if (me.data && me.data.user.role !== 'ADMIN') {
    return (
      <EmptyState
        title={messages.users.forbiddenTitle}
        description={messages.users.forbiddenDescription}
      />
    );
  }
  return <UsersPageContent />;
}

function UsersPageContent() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<InternalUser | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Só volta à página 1 quando a busca muda de fato (não ao abrir a tela).
  useEffect(() => {
    const next = search.trim();
    if (next === debounced) return;
    const timer = setTimeout(() => {
      setDebounced(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, debounced]);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (debounced) params.set('search', debounced);
  if (role) params.set('role', role);
  if (status) params.set('status', status);
  const query = useQuery({
    queryKey: [...USERS_QUERY_KEY, params.toString()],
    queryFn: () => apiGet<Page>(`/v1/users?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const open = (user: InternalUser | null) => {
    setEditing(user);
    setDialogOpen(true);
  };

  const columns: Column<InternalUser>[] = [
    {
      key: 'user',
      header: t.colUser,
      cell: (u) => (
        <div className="flex flex-col">
          <span className="font-medium text-on-surface">{u.name}</span>
          <span className="text-body-sm text-on-surface-variant">{u.email}</span>
        </div>
      ),
    },
    { key: 'role', header: t.colRole, cell: (u) => messages.roles[u.role] },
    { key: 'clients', header: t.colClients, cell: clientsLabel },
    {
      key: 'status',
      header: t.colStatus,
      cell: (u) => <StatusBadge tone={STATUS_TONE[u.status]}>{t.status[u.status]}</StatusBadge>,
    },
    {
      key: 'actions',
      header: t.colActions,
      align: 'right',
      cell: (u) => (
        <IconButton label={t.edit(u.name)} onClick={() => open(u)}>
          <Pencil size={16} aria-hidden />
        </IconButton>
      ),
    },
  ];

  const totals = query.data?.totals;
  const kpis = [
    { label: t.kpiTotal, value: totals?.total },
    { label: t.kpiActive, value: totals?.active },
    { label: t.kpiPending, value: totals?.pending },
    { label: t.kpiArchived, value: totals?.archived },
  ];

  return (
    <>
      <section className="flex flex-col gap-4">
        <PageHeader
          title={t.title}
          description={t.description}
          actions={
            <Button onClick={() => open(null)} icon={<Plus size={16} aria-hidden />}>
              {t.new}
            </Button>
          }
        />
        <SettingsTabs role="ADMIN" />
      </section>

      <section aria-label={t.title} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="gap-1">
            <span className="text-label-lg text-on-surface-variant">{kpi.label}</span>
            <span className="font-headline text-headline-lg text-on-surface">
              {kpi.value ?? '–'}
            </span>
          </Card>
        ))}
      </section>

      <section className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute bottom-3 left-3 text-on-surface-variant"
            aria-hidden
          />
          <TextField
            label={t.search}
            type="search"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <SelectField
          label={t.filterRole}
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: t.all },
            ...INTERNAL_ROLES.map((r) => ({ value: r, label: messages.roles[r] })),
          ]}
        />
        <SelectField
          label={t.filterStatus}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: '', label: t.all },
            ...(['ACTIVE', 'PENDING', 'INACTIVE', 'ARCHIVED'] as const).map((s) => ({
              value: s,
              label: t.status[s],
            })),
          ]}
        />
      </section>

      <DataTable
        caption={t.caption}
        columns={columns}
        rows={query.data?.items}
        getRowKey={(u) => u.id}
        loading={query.isPending}
        error={query.isError ? query.error.message : null}
        onRetry={() => void query.refetch()}
        empty={{ title: t.emptyTitle, description: t.emptyDescription }}
      />
      {query.data && query.data.total > PAGE_SIZE && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={query.data.total}
          onPageChange={setPage}
        />
      )}

      <UserFormDialog user={editing} open={dialogOpen} onOpenChange={setDialogOpen} />
    </>
  );
}
