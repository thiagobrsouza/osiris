import type { TicketDetail, TicketStatusView, TicketView } from './types';

export const STATUSES: TicketStatusView[] = [
  { id: 's-open', name: 'Aberto', color: '#0369A1', category: 'OPEN', active: true },
  { id: 's-work', name: 'Em atendimento', color: '#0F766E', category: 'IN_PROGRESS', active: true },
  {
    id: 's-wait',
    name: 'Aguardando retorno',
    color: '#B45309',
    category: 'WAITING_REQUESTER',
    active: true,
  },
  { id: 's-done', name: 'Resolvido', color: '#466460', category: 'RESOLVED', active: true },
  { id: 's-closed', name: 'Fechado', color: '#3E4947', category: 'CLOSED', active: true },
];

export function ticket(overrides: Partial<TicketView> = {}): TicketView {
  return {
    id: 't1',
    number: 4092,
    protocol: 'INC-4092',
    subject: 'Lentidão no ERP fiscal',
    description: 'O fechamento leva 10 minutos por nota.',
    priority: 'HIGH',
    version: 3,
    status: STATUSES[1]!,
    client: { id: 'c1', name: 'Construtora Horizonte' },
    requester: { id: 'r1', name: 'Carlos Souza' },
    assignee: { id: 'u1', name: 'Mariana Costa' },
    asset: null,
    createdAt: '2026-12-09T14:10:00.000Z',
    lastActivityAt: '2026-12-09T14:18:00.000Z',
    resolvedAt: null,
    closedAt: null,
    resolution: { seconds: 2 * 86400 + 4 * 3600 + 15 * 60, running: true },
    ...overrides,
  };
}

export function detail(overrides: Partial<TicketDetail> = {}): TicketDetail {
  return {
    ...ticket(),
    events: [
      {
        id: 'e1',
        type: 'REPLY',
        channel: 'WEB',
        body: 'Estou verificando o servidor.',
        changes: null,
        createdAt: '2026-12-09T14:15:00.000Z',
        author: { id: 'u1', name: 'Mariana Costa', role: 'ANALYST' },
      },
      {
        id: 'e2',
        type: 'NOTE',
        channel: 'WEB',
        body: 'Disco do servidor cheio.',
        changes: null,
        createdAt: '2026-12-09T14:16:00.000Z',
        author: { id: 'u1', name: 'Mariana Costa', role: 'ANALYST' },
      },
      {
        id: 'e3',
        type: 'CHANGE',
        channel: 'WEB',
        body: null,
        changes: [{ field: 'priority', from: 'MEDIUM', to: 'HIGH' }],
        createdAt: '2026-12-09T14:17:00.000Z',
        author: { id: 'u1', name: 'Mariana Costa', role: 'ANALYST' },
      },
    ],
    ...overrides,
  };
}
