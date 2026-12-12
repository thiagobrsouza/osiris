import { Injectable } from '@nestjs/common';
import { type ClientScope, ClientScopeService, clientWhere } from '../../common/auth/client-scope';
import type { AuthUser } from '../../common/auth/auth.types';
import { buildXlsx, type XlsxCell } from '../../common/spreadsheet/xlsx';
import { addDays, daysBetween } from '../../common/validation/dates';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { protocol } from '../tickets/ticket-lifecycle';
import type { TicketReportInput } from './reports.schemas';

const TIME_ZONE = 'America/Sao_Paulo';
/** Brasília não tem horário de verão desde 2019. */
const OFFSET = '-03:00';
/** Até 62 dias o período é agrupado por dia; acima disso, por mês. */
const DAILY_LIMIT_DAYS = 62;
const TOP_LIMIT = 10;

export interface ReportGroup {
  key: string;
  label: string;
  total: number;
  concluded: number;
  /** Média do tempo de resolução dos concluídos, em segundos (nulo sem concluídos). */
  avgResolutionSeconds: number | null;
}

export interface TicketReport {
  filters: TicketReportInput & { granularity: 'day' | 'month' | null };
  totals: { total: number; concluded: number; avgResolutionSeconds: number | null };
  groups: ReportGroup[];
  /** "Top 10 solicitações": assuntos mais frequentes (sem diferença de maiúsculas e espaços). */
  topRequests: { subject: string; count: number }[];
}

interface Row {
  number: number;
  subject: string;
  priority: string;
  createdAt: Date;
  resolvedAt: Date | null;
  resolutionSeconds: number;
  client: { id: string; name: string };
  requester: { name: string | null };
  assignee: { id: string; name: string | null } | null;
  status: { name: string; category: string };
}

const isConcluded = (row: Row) =>
  row.status.category === 'RESOLVED' || row.status.category === 'CLOSED';

const average = (rows: Row[]) => {
  const done = rows.filter(isConcluded);
  return done.length
    ? Math.round(done.reduce((s, r) => s + r.resolutionSeconds, 0) / done.length)
    : null;
};

const dayKey = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date);
const brDate = (iso: string) => iso.split('-').reverse().join('/');
const brDateTime = (date: Date) =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIME_ZONE,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);

/** "2 d 4 h 15 min", igual às telas (H16). */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return 'menos de 1 min';
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  return [d && `${d} d`, h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const VIEW_LABELS = { client: 'Cliente', period: 'Período', analyst: 'Analista' } as const;
const PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Alta',
  CRITICAL: 'Crítica',
};

/** H30: relatório consolidado de chamados (por cliente, período ou analista) e planilha XLSX. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: ClientScopeService,
  ) {}

  /** Filtros da tela: clientes do escopo e analistas que já atenderam chamados desses clientes. */
  async options(user: AuthUser) {
    const scope = await this.scopes.forUser(user);
    const [clients, analysts] = await Promise.all([
      this.prisma.client.findMany({
        where: clientWhere(scope, 'id') as Prisma.ClientWhereInput,
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.user.findMany({
        where: { assignedTickets: { some: clientWhere(scope) as Prisma.TicketWhereInput } },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { clients, analysts };
  }

  async tickets(user: AuthUser, input: TicketReportInput): Promise<TicketReport> {
    return this.build(input, await this.rows(await this.scopes.forUser(user), input));
  }

  async ticketsXlsx(
    user: AuthUser,
    input: TicketReportInput,
  ): Promise<{ filename: string; file: Buffer }> {
    const rows = await this.rows(await this.scopes.forUser(user), input);
    const report = this.build(input, rows);
    const header = (cells: XlsxCell[]) => cells;
    const file = buildXlsx([
      {
        name: 'Resumo',
        rows: [
          ['Relatório de chamados'],
          ['Período', `${brDate(input.from)} a ${brDate(input.to)}`],
          ['Visão', VIEW_LABELS[input.view]],
          [],
          ['Chamados no período', report.totals.total],
          ['Concluídos', report.totals.concluded],
          ['Tempo médio de resolução', formatDuration(report.totals.avgResolutionSeconds)],
        ],
      },
      {
        name: `Por ${VIEW_LABELS[input.view].toLowerCase()}`,
        rows: [
          header([
            VIEW_LABELS[input.view],
            'Chamados',
            'Concluídos',
            'Tempo médio',
            'Tempo médio (horas)',
          ]),
          ...report.groups.map((g) => [
            g.label,
            g.total,
            g.concluded,
            formatDuration(g.avgResolutionSeconds),
            g.avgResolutionSeconds === null ? null : Math.round(g.avgResolutionSeconds / 36) / 100,
          ]),
        ],
      },
      {
        name: 'Top 10 solicitações',
        rows: [
          header(['Assunto', 'Chamados']),
          ...report.topRequests.map((t) => [t.subject, t.count]),
        ],
      },
      {
        name: 'Chamados',
        rows: [
          header([
            'Protocolo',
            'Assunto',
            'Cliente',
            'Requisitante',
            'Analista',
            'Status',
            'Prioridade',
            'Aberto em',
            'Resolvido em',
            'Tempo de resolução',
          ]),
          ...rows.map((r) => [
            protocol(r.number),
            r.subject,
            r.client.name,
            r.requester.name,
            r.assignee?.name ?? 'Sem responsável',
            r.status.name,
            PRIORITY_LABELS[r.priority] ?? r.priority,
            brDateTime(r.createdAt),
            r.resolvedAt ? brDateTime(r.resolvedAt) : null,
            isConcluded(r) ? formatDuration(r.resolutionSeconds) : null,
          ]),
        ],
      },
    ]);
    return { filename: `relatorio-chamados-${input.from}-a-${input.to}.xlsx`, file };
  }

  /** Chamados abertos no período, dentro do escopo do usuário e dos filtros. */
  private rows(scope: ClientScope, input: TicketReportInput): Promise<Row[]> {
    const where: Prisma.TicketWhereInput = {
      AND: [
        clientWhere(scope) as Prisma.TicketWhereInput,
        input.clientId ? { clientId: input.clientId } : {},
        input.assigneeId ? { assigneeId: input.assigneeId } : {},
        {
          createdAt: {
            gte: new Date(`${input.from}T00:00:00${OFFSET}`),
            lt: new Date(`${addDays(input.to, 1)}T00:00:00${OFFSET}`),
          },
        },
      ],
    };
    return this.prisma.ticket.findMany({
      where,
      orderBy: { number: 'asc' },
      select: {
        number: true,
        subject: true,
        priority: true,
        createdAt: true,
        resolvedAt: true,
        resolutionSeconds: true,
        client: { select: { id: true, name: true } },
        requester: { select: { name: true } },
        assignee: { select: { id: true, name: true } },
        status: { select: { name: true, category: true } },
      },
    });
  }

  private build(input: TicketReportInput, rows: Row[]): TicketReport {
    const granularity =
      input.view === 'period'
        ? daysBetween(input.from, input.to) < DAILY_LIMIT_DAYS
          ? 'day'
          : 'month'
        : null;
    const buckets = new Map<string, { label: string; rows: Row[] }>();
    const add = (key: string, label: string, row: Row) => {
      const bucket = buckets.get(key) ?? { label, rows: [] };
      bucket.rows.push(row);
      buckets.set(key, bucket);
    };
    for (const row of rows) {
      if (input.view === 'client') add(row.client.id, row.client.name, row);
      else if (input.view === 'analyst')
        add(row.assignee?.id ?? '', row.assignee?.name ?? 'Sem responsável', row);
      else {
        const day = dayKey(row.createdAt);
        if (granularity === 'day') add(day, brDate(day), row);
        else {
          const [year, month] = day.split('-');
          add(`${year}-${month}`, `${MONTHS[Number(month) - 1]}/${year}`, row);
        }
      }
    }
    const groups = [...buckets.entries()].map(([key, b]) => ({
      key,
      label: b.label,
      total: b.rows.length,
      concluded: b.rows.filter(isConcluded).length,
      avgResolutionSeconds: average(b.rows),
    }));
    // Período em ordem cronológica; cliente e analista do maior volume para o menor.
    if (input.view === 'period') groups.sort((a, b) => a.key.localeCompare(b.key));
    else groups.sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'pt-BR'));

    const subjects = new Map<string, { subject: string; count: number }>();
    for (const row of rows) {
      const key = row.subject.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
      const entry = subjects.get(key) ?? {
        subject: row.subject.trim().replace(/\s+/g, ' '),
        count: 0,
      };
      entry.count++;
      subjects.set(key, entry);
    }
    const topRequests = [...subjects.values()]
      .sort((a, b) => b.count - a.count || a.subject.localeCompare(b.subject, 'pt-BR'))
      .slice(0, TOP_LIMIT);

    return {
      filters: { ...input, granularity },
      totals: {
        total: rows.length,
        concluded: rows.filter(isConcluded).length,
        avgResolutionSeconds: average(rows),
      },
      groups,
      topRequests,
    };
  }
}
