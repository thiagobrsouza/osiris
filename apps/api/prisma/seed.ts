/**
 * Dados de exemplo para desenvolvimento e demonstração. Idempotente: pode rodar várias vezes.
 * Uso: `run setup` (ou `npm run db:seed -w @osiris/api`).
 *
 * Usuários de exemplo só fora de produção. A senha de todos vem de SEED_USER_PASSWORD (.env),
 * gerada pelo `run setup`: nenhuma senha fica no código.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Role } from '../src/generated/prisma/client';

import { seedDemoData } from './demo-data';
import { loadEnvFile } from '../src/config/load-env-file';
import { hashPassword } from '../src/common/security/password';
import { withCnpjCheckDigits } from '../src/common/validation/cnpj';
import {
  DEFAULT_SECURITY_SETTINGS,
  SECURITY_SETTING_KEY,
} from '../src/modules/settings/security-settings';
import {
  DEFAULT_TICKET_FLOW,
  DEFAULT_TICKET_STATUSES,
  TICKET_FLOW_SETTING_KEY,
} from '../src/modules/settings/ticket-flow-settings';
import { WELCOME_SETTING_KEY } from '../src/modules/system/system.constants';

/** Clientes fictícios (CNPJs válidos gerados a partir de bases inventadas). */
export const SAMPLE_CLIENTS = [
  { key: 'vida', name: 'Clínica Vida Plena Ltda.', cnpj: withCnpjCheckDigits('451238760001') },
  {
    key: 'horizonte',
    name: 'Construtora Horizonte S.A.',
    cnpj: withCnpjCheckDigits('328914570001'),
  },
  { key: 'aurora', name: 'Escola Aurora', cnpj: withCnpjCheckDigits('719305820001') },
] as const;

type ClientKey = (typeof SAMPLE_CLIENTS)[number]['key'];

interface SampleUser {
  name: string;
  email: string;
  role: Role;
  allClients?: boolean;
  clients?: ClientKey[];
  client?: ClientKey;
  pending?: boolean;
}

/** E-mails no domínio reservado `.test` (nunca entregues fora do Mailpit). */
export const SAMPLE_USERS: readonly SampleUser[] = [
  { name: 'Ana Administradora', email: 'admin@osiris.test', role: 'ADMIN', allClients: true },
  { name: 'Gustavo Gerente', email: 'gerente@osiris.test', role: 'MANAGER', allClients: true },
  { name: 'Mariana Costa', email: 'mariana@osiris.test', role: 'ANALYST', allClients: true },
  { name: 'Rafael Lima', email: 'rafael@osiris.test', role: 'ANALYST', clients: ['vida'] },
  { name: 'Beatriz Lemos', email: 'beatriz@vidaplena.test', role: 'REQUESTER', client: 'vida' },
  { name: 'Carlos Souza', email: 'carlos@horizonte.test', role: 'REQUESTER', client: 'horizonte' },
  {
    name: 'Daniela Prado',
    email: 'daniela@aurora.test',
    role: 'REQUESTER',
    client: 'aurora',
    pending: true,
  },
];

export interface SeedOptions {
  /** Cria clientes e usuários de exemplo (nunca em produção). */
  sampleData: boolean;
  /** Senha dos usuários de exemplo. */
  samplePassword?: string;
  /** Completa com inventário, chamados variados, GMUDs e artigos para demonstração (T049). */
  demoData?: boolean;
}

export async function seed(prisma: PrismaClient, options: SeedOptions): Promise<void> {
  await prisma.setting.upsert({
    where: { key: WELCOME_SETTING_KEY },
    update: {},
    create: { key: WELCOME_SETTING_KEY, value: { message: 'Osiris conectado ao banco de dados.' } },
  });
  await prisma.setting.upsert({
    where: { key: SECURITY_SETTING_KEY },
    update: {},
    create: { key: SECURITY_SETTING_KEY, value: DEFAULT_SECURITY_SETTINGS },
  });
  await prisma.setting.upsert({
    where: { key: TICKET_FLOW_SETTING_KEY },
    update: {},
    create: { key: TICKET_FLOW_SETTING_KEY, value: DEFAULT_TICKET_FLOW },
  });
  // Só na primeira vez: depois os status são do administrador (renomear, desativar).
  if ((await prisma.ticketStatus.count()) === 0) {
    await prisma.ticketStatus.createMany({
      data: DEFAULT_TICKET_STATUSES.map((status, index) => ({
        ...status,
        system: status.system ?? false,
        position: index + 1,
      })),
    });
  }

  if (!options.sampleData) return;
  if (!options.samplePassword || options.samplePassword.length < 12) {
    throw new Error('SEED_USER_PASSWORD ausente ou com menos de 12 caracteres. Rode `run setup`.');
  }

  const clientIds = new Map<ClientKey, string>();
  for (const sample of SAMPLE_CLIENTS) {
    const client = await prisma.client.upsert({
      where: { cnpj: sample.cnpj },
      update: {},
      create: { name: sample.name, cnpj: sample.cnpj },
    });
    clientIds.set(sample.key, client.id);
  }

  const passwordHash = await hashPassword(options.samplePassword);
  for (const sample of SAMPLE_USERS) {
    const user = await prisma.user.upsert({
      where: { email: sample.email },
      update: {},
      create: {
        name: sample.name,
        email: sample.email,
        role: sample.role,
        status: sample.pending ? 'PENDING' : 'ACTIVE',
        passwordHash: sample.pending ? null : passwordHash,
        allClients: sample.allClients ?? false,
        clientId: sample.client ? clientIds.get(sample.client) : null,
      },
    });
    for (const key of sample.clients ?? []) {
      await prisma.userClient.upsert({
        where: { userId_clientId: { userId: user.id, clientId: clientIds.get(key)! } },
        update: {},
        create: { userId: user.id, clientId: clientIds.get(key)! },
      });
    }
  }

  await seedSampleTickets(prisma);
  if (options.demoData) await seedDemoData(prisma, clientIds, passwordHash);
}

/** Dois chamados de exemplo para a fila não começar vazia (só se ainda não houver chamados). */
async function seedSampleTickets(prisma: PrismaClient): Promise<void> {
  if ((await prisma.ticket.count()) > 0) return;
  const [beatriz, carlos, mariana, open, inProgress] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: 'beatriz@vidaplena.test' } }),
    prisma.user.findUniqueOrThrow({ where: { email: 'carlos@horizonte.test' } }),
    prisma.user.findUniqueOrThrow({ where: { email: 'mariana@osiris.test' } }),
    prisma.ticketStatus.findFirstOrThrow({
      where: { category: 'OPEN' },
      orderBy: { position: 'asc' },
    }),
    prisma.ticketStatus.findFirstOrThrow({
      where: { category: 'IN_PROGRESS' },
      orderBy: { position: 'asc' },
    }),
  ]);
  await prisma.ticket.create({
    data: {
      clientId: beatriz.clientId!,
      requesterId: beatriz.id,
      statusId: open.id,
      subject: 'Erro de autenticação no Microsoft 365',
      description: 'Desde hoje cedo não consigo entrar no Outlook; aparece "senha incorreta".',
      priority: 'MEDIUM',
    },
  });
  await prisma.ticket.create({
    data: {
      clientId: carlos.clientId!,
      requesterId: carlos.id,
      assigneeId: mariana.id,
      statusId: inProgress.id,
      subject: 'Lentidão no ERP fiscal',
      description: 'O fechamento do mês está levando mais de 10 minutos por nota.',
      priority: 'HIGH',
      events: {
        create: {
          authorId: mariana.id,
          type: 'REPLY',
          body: 'Recebido. Estou verificando o servidor do ERP e retorno em seguida.',
        },
      },
    },
  });
}

async function main(): Promise<void> {
  loadEnvFile();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL não definida. Rode `run setup`.');
  const production = process.env.NODE_ENV === 'production';
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await seed(prisma, {
      sampleData: !production,
      demoData: !production,
      samplePassword: process.env.SEED_USER_PASSWORD,
    });
    process.stdout.write(
      production
        ? 'Configurações iniciais aplicadas.\n'
        : 'Dados de exemplo aplicados. Usuários em README ("Usuários de exemplo"); senha em SEED_USER_PASSWORD no .env.\n',
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    process.stderr.write(
      `Falha no seed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  });
}
