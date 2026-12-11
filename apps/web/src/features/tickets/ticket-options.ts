import { useQuery } from '@tanstack/react-query';
import type { ClientsPage, RequesterView } from '@/features/clients/types';
import { apiGet } from '@/lib/api';

interface Option {
  value: string;
  label: string;
}

/** Clientes ativos do escopo (a API já filtra pelos associados). */
export function useClientOptions(enabled = true) {
  return useQuery({
    queryKey: ['ticket-options', 'clients'],
    queryFn: async (): Promise<Option[]> => {
      const page = await apiGet<ClientsPage>('/v1/clients?archived=false&pageSize=100');
      return page.items.map((c) => ({ value: c.id, label: c.name }));
    },
    enabled,
  });
}

export function useRequesterOptions(clientId: string) {
  return useQuery({
    queryKey: ['ticket-options', 'requesters', clientId],
    queryFn: async (): Promise<Option[]> => {
      const page = await apiGet<{ items: RequesterView[] }>(
        `/v1/clients/${clientId}/requesters?group=current&pageSize=100`,
      );
      return page.items.map((r) => ({ value: r.id, label: r.name }));
    },
    enabled: clientId !== '',
  });
}

/** Ativos não arquivados do cliente (vínculo opcional do chamado, ADR-031). */
export function useAssetOptions(clientId: string) {
  return useQuery({
    queryKey: ['ticket-options', 'assets', clientId],
    queryFn: async (): Promise<Option[]> => {
      const page = await apiGet<{ items: Array<{ id: string; code: string; name: string }> }>(
        `/v1/assets?clientId=${clientId}&pageSize=100&sort=name&dir=asc`,
      );
      return page.items.map((a) => ({ value: a.id, label: `${a.code} ${a.name}` }));
    },
    enabled: clientId !== '',
  });
}

/** H15: só analistas com acesso ao cliente do chamado. */
export function useAssigneeOptions(clientId: string) {
  return useQuery({
    queryKey: ['ticket-options', 'assignees', clientId],
    queryFn: async (): Promise<Option[]> => {
      const users = await apiGet<Array<{ id: string; name: string }>>(
        `/v1/tickets/assignee-options?clientId=${clientId}`,
      );
      return users.map((u) => ({ value: u.id, label: u.name }));
    },
    enabled: clientId !== '',
  });
}
