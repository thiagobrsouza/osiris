/**
 * Dados de demonstração (T049): catálogo, ativos, licenças, chamados variados, GMUDs e artigos.
 * Só fora de produção, depois dos clientes e usuários de exemplo. Idempotente: cada bloco só roda
 * se a sua tabela ainda estiver vazia (o que o usuário criou nunca é duplicado nem alterado).
 * Datas relativas a "agora", para o dashboard e os alertas de vencimento terem o que mostrar.
 */
import type {
  ChangeRisk,
  ChangeStatus,
  PrismaClient,
  TicketEventType,
  TicketPriority,
  TicketStatusCategory,
} from '../src/generated/prisma/client';
import { protocol } from '../src/modules/tickets/ticket-lifecycle';

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Data (coluna `date`) a `days` dias de hoje, em UTC meia-noite. */
function dateIn(days: number, now: Date): Date {
  const d = new Date(now.getTime() + days * DAY);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Requisitantes extras (mesma senha dos usuários de exemplo). */
export const DEMO_REQUESTERS = [
  { name: 'Fernanda Rocha', email: 'fernanda@vidaplena.test', client: 'vida' },
  { name: 'João Martins', email: 'joao@horizonte.test', client: 'horizonte' },
  { name: 'Luiza Alves', email: 'luiza@aurora.test', client: 'aurora' },
] as const;

const CATALOG = {
  types: ['Notebook', 'Desktop', 'Servidor', 'Impressora', 'Switch', 'Software'],
  manufacturers: ['Dell', 'Lenovo', 'HP', 'Cisco', 'Microsoft', 'ESET'],
  models: [
    { key: 'latitude', name: 'Latitude 5440', manufacturer: 'Dell', type: 'Notebook' },
    { key: 'thinkpad', name: 'ThinkPad E14', manufacturer: 'Lenovo', type: 'Notebook' },
    { key: 'optiplex', name: 'OptiPlex 7010', manufacturer: 'Dell', type: 'Desktop' },
    { key: 'poweredge', name: 'PowerEdge T150', manufacturer: 'Dell', type: 'Servidor' },
    { key: 'laserjet', name: 'LaserJet Pro M404', manufacturer: 'HP', type: 'Impressora' },
    { key: 'catalyst', name: 'Catalyst 1000-24T', manufacturer: 'Cisco', type: 'Switch' },
    {
      key: 'm365',
      name: 'Microsoft 365 Business Standard',
      manufacturer: 'Microsoft',
      type: 'Software',
    },
    { key: 'win11', name: 'Windows 11 Pro', manufacturer: 'Microsoft', type: 'Software' },
    { key: 'eset', name: 'ESET Endpoint Security', manufacturer: 'ESET', type: 'Software' },
  ],
} as const;

type ModelKey = (typeof CATALOG.models)[number]['key'];
type ClientKey = 'vida' | 'horizonte' | 'aurora';

interface DemoAsset {
  key: string;
  client: ClientKey;
  model: ModelKey;
  name: string;
  serial: string;
  owner?: string;
  entryDays: number;
  expiryDays?: number;
  maintenance?: boolean;
  archived?: boolean;
}

const ASSETS: readonly DemoAsset[] = [
  {
    key: 'vida-nb1',
    client: 'vida',
    model: 'latitude',
    name: 'Notebook Recepção',
    serial: 'DL5440-7781',
    owner: 'beatriz@vidaplena.test',
    entryDays: -400,
    expiryDays: 20,
  },
  {
    key: 'vida-nb2',
    client: 'vida',
    model: 'latitude',
    name: 'Notebook Diretoria',
    serial: 'DL5440-7790',
    owner: 'fernanda@vidaplena.test',
    entryDays: -200,
    expiryDays: 530,
  },
  {
    key: 'vida-pc1',
    client: 'vida',
    model: 'optiplex',
    name: 'Desktop Consultório 1',
    serial: 'DO7010-1123',
    entryDays: -700,
    expiryDays: 380,
  },
  {
    key: 'vida-srv',
    client: 'vida',
    model: 'poweredge',
    name: 'Servidor de Arquivos',
    serial: 'PET150-0042',
    entryDays: -900,
    expiryDays: 6,
  },
  {
    key: 'vida-prn',
    client: 'vida',
    model: 'laserjet',
    name: 'Impressora Recepção',
    serial: 'HPM404-5521',
    entryDays: -500,
    maintenance: true,
  },
  {
    key: 'hor-nb1',
    client: 'horizonte',
    model: 'thinkpad',
    name: 'Notebook Engenharia',
    serial: 'LNE14-3301',
    owner: 'carlos@horizonte.test',
    entryDays: -300,
    expiryDays: 430,
  },
  {
    key: 'hor-nb2',
    client: 'horizonte',
    model: 'thinkpad',
    name: 'Notebook Obras',
    serial: 'LNE14-3315',
    owner: 'joao@horizonte.test',
    entryDays: -150,
    expiryDays: 580,
  },
  {
    key: 'hor-srv',
    client: 'horizonte',
    model: 'poweredge',
    name: 'Servidor ERP',
    serial: 'PET150-0107',
    entryDays: -800,
    expiryDays: 45,
  },
  {
    key: 'hor-sw',
    client: 'horizonte',
    model: 'catalyst',
    name: 'Switch Escritório',
    serial: 'CAT1000-8812',
    entryDays: -1000,
    expiryDays: -15,
  },
  {
    key: 'hor-old',
    client: 'horizonte',
    model: 'optiplex',
    name: 'Desktop Almoxarifado (baixado)',
    serial: 'DO7010-0099',
    entryDays: -1800,
    archived: true,
  },
  {
    key: 'aur-pc1',
    client: 'aurora',
    model: 'optiplex',
    name: 'Desktop Secretaria',
    serial: 'DO7010-2210',
    owner: 'luiza@aurora.test',
    entryDays: -250,
    expiryDays: 480,
  },
  {
    key: 'aur-pc2',
    client: 'aurora',
    model: 'optiplex',
    name: 'Desktop Laboratório 1',
    serial: 'DO7010-2211',
    entryDays: -250,
    expiryDays: 480,
  },
  {
    key: 'aur-prn',
    client: 'aurora',
    model: 'laserjet',
    name: 'Impressora Sala dos Professores',
    serial: 'HPM404-6630',
    entryDays: -600,
    expiryDays: 25,
  },
];

interface DemoLicense {
  client: ClientKey;
  model: ModelKey;
  name: string;
  serialKey: string;
  quantity: number;
  entryDays: number;
  expiryDays?: number;
  assets: string[];
}

const LICENSES: readonly DemoLicense[] = [
  {
    client: 'vida',
    model: 'm365',
    name: 'Microsoft 365 – Clínica Vida Plena',
    serialKey: 'CONTRATO-M365-VIDA-2026',
    quantity: 10,
    entryDays: -340,
    expiryDays: 25,
    assets: ['vida-nb1', 'vida-nb2', 'vida-pc1'],
  },
  {
    client: 'vida',
    model: 'eset',
    name: 'Antivírus – Clínica Vida Plena',
    serialKey: 'ESET-VIDA-XXXX-1029',
    quantity: 5,
    entryDays: -380,
    expiryDays: -10,
    assets: ['vida-nb1', 'vida-pc1'],
  },
  {
    client: 'horizonte',
    model: 'm365',
    name: 'Microsoft 365 – Construtora Horizonte',
    serialKey: 'CONTRATO-M365-HOR-2026',
    quantity: 25,
    entryDays: -100,
    expiryDays: 265,
    assets: ['hor-nb1', 'hor-nb2'],
  },
  {
    client: 'horizonte',
    model: 'win11',
    name: 'Windows 11 Pro (OEM)',
    serialKey: 'OEM-W11-HOR-LOTE-07',
    quantity: 2,
    entryDays: -300,
    assets: ['hor-nb1', 'hor-nb2'],
  },
  {
    client: 'aurora',
    model: 'eset',
    name: 'Antivírus – Escola Aurora',
    serialKey: 'ESET-AUR-XXXX-5560',
    quantity: 30,
    entryDays: -200,
    expiryDays: 165,
    assets: ['aur-pc1', 'aur-pc2'],
  },
];

interface DemoTicket {
  requester: string;
  assignee?: string;
  category: TicketStatusCategory;
  statusName?: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  createdDays: number;
  /** Horas até a resolução (resolvidos/fechados). */
  resolvedAfterHours?: number;
  asset?: string;
  events?: {
    type: TicketEventType;
    author: 'requester' | 'assignee';
    body: string;
    afterHours: number;
  }[];
}

const TICKETS: readonly DemoTicket[] = [
  {
    requester: 'fernanda@vidaplena.test',
    category: 'OPEN',
    priority: 'HIGH',
    createdDays: -0.1,
    asset: 'vida-srv',
    subject: 'Servidor de arquivos sem espaço',
    description:
      'A pasta compartilhada "Prontuários" avisa que o disco está cheio e não salva novos arquivos.',
  },
  {
    requester: 'luiza@aurora.test',
    category: 'OPEN',
    priority: 'LOW',
    createdDays: -1,
    subject: 'Instalar leitor de PDF no laboratório',
    description:
      'Precisamos de um leitor de PDF nos computadores do laboratório para as aulas da próxima semana.',
  },
  {
    requester: 'joao@horizonte.test',
    assignee: 'mariana@osiris.test',
    category: 'IN_PROGRESS',
    priority: 'CRITICAL',
    createdDays: -0.3,
    asset: 'hor-srv',
    subject: 'ERP fora do ar na obra Jardim Sul',
    description:
      'Ninguém da obra consegue acessar o ERP desde as 8h. A medição precisa ser enviada hoje.',
    events: [
      {
        type: 'REPLY',
        author: 'assignee',
        body: 'Identificamos queda do serviço de banco do ERP. Reiniciando agora.',
        afterHours: 0.5,
      },
      {
        type: 'NOTE',
        author: 'assignee',
        body: 'Log do PostgreSQL do ERP mostra disco de log cheio. Avaliar GMUD para ampliar.',
        afterHours: 1,
      },
    ],
  },
  {
    requester: 'beatriz@vidaplena.test',
    assignee: 'rafael@osiris.test',
    category: 'WAITING_REQUESTER',
    priority: 'MEDIUM',
    createdDays: -3,
    asset: 'vida-prn',
    subject: 'Impressora da recepção manchando as folhas',
    description: 'As guias saem com uma faixa preta na lateral.',
    events: [
      {
        type: 'REPLY',
        author: 'assignee',
        body: 'Trocamos o fusor. Pode imprimir uma página de teste e nos dizer se melhorou?',
        afterHours: 26,
      },
    ],
  },
  {
    requester: 'carlos@horizonte.test',
    assignee: 'mariana@osiris.test',
    category: 'RESOLVED',
    priority: 'MEDIUM',
    createdDays: -5,
    resolvedAfterHours: 3,
    asset: 'hor-nb1',
    subject: 'VPN não conecta no notebook',
    description: 'Fora do escritório a VPN fica em "conectando" e não passa disso.',
    events: [
      {
        type: 'REPLY',
        author: 'assignee',
        body: 'Atualizamos o cliente VPN e o certificado. Pode testar?',
        afterHours: 2,
      },
      { type: 'REPLY', author: 'requester', body: 'Funcionou, obrigado!', afterHours: 3 },
    ],
  },
  {
    requester: 'beatriz@vidaplena.test',
    assignee: 'rafael@osiris.test',
    category: 'CLOSED',
    statusName: 'Fechado',
    priority: 'LOW',
    createdDays: -12,
    resolvedAfterHours: 20,
    subject: 'Criar e-mail para nova recepcionista',
    description:
      'A Paula começa na segunda-feira e precisa de e-mail e acesso ao sistema de agenda.',
    events: [
      {
        type: 'REPLY',
        author: 'assignee',
        body: 'Conta criada; os dados de acesso foram entregues pessoalmente.',
        afterHours: 20,
      },
    ],
  },
  {
    requester: 'luiza@aurora.test',
    assignee: 'mariana@osiris.test',
    category: 'CLOSED',
    statusName: 'Fechado',
    priority: 'HIGH',
    createdDays: -18,
    resolvedAfterHours: 6,
    asset: 'aur-pc1',
    subject: 'Computador da secretaria não liga',
    description: 'Apertamos o botão e nada acontece. As matrículas estão paradas.',
    events: [
      {
        type: 'NOTE',
        author: 'assignee',
        body: 'Fonte queimada; trocada por uma do estoque.',
        afterHours: 5,
      },
    ],
  },
  {
    requester: 'joao@horizonte.test',
    category: 'CLOSED',
    statusName: 'Encerrado sem resposta',
    priority: 'LOW',
    createdDays: -25,
    resolvedAfterHours: 120,
    subject: 'Dúvida sobre acesso ao Wi-Fi visitante',
    description: 'Qual é a senha do Wi-Fi para os fornecedores na sala de reunião?',
  },
  {
    requester: 'fernanda@vidaplena.test',
    assignee: 'rafael@osiris.test',
    category: 'RESOLVED',
    priority: 'MEDIUM',
    createdDays: -8,
    resolvedAfterHours: 30,
    subject: 'Backup noturno com falha',
    description: 'Recebemos e-mail do backup dizendo "falha" nas últimas duas noites.',
    events: [
      {
        type: 'REPLY',
        author: 'assignee',
        body: 'O disco externo estava desconectado. Reconectado e backup refeito com sucesso.',
        afterHours: 30,
      },
    ],
  },
  {
    requester: 'carlos@horizonte.test',
    assignee: 'mariana@osiris.test',
    category: 'IN_PROGRESS',
    priority: 'MEDIUM',
    createdDays: -2,
    subject: 'Liberar acesso à pasta de projetos para estagiário',
    description: 'O estagiário Pedro precisa de leitura na pasta Projetos/2027.',
  },
];

interface DemoChange {
  client: ClientKey;
  owner: string;
  approver?: string;
  title: string;
  description: string;
  risk: ChangeRisk;
  status: ChangeStatus;
  approvalRequired: boolean;
  startsInDays: number;
  hours: number;
  ticketSubject?: string;
}

const CHANGES: readonly DemoChange[] = [
  {
    client: 'horizonte',
    owner: 'mariana@osiris.test',
    approver: 'carlos@horizonte.test',
    risk: 'HIGH',
    status: 'AWAITING_APPROVAL',
    approvalRequired: true,
    startsInDays: 2,
    hours: 3,
    title: 'Ampliar disco do servidor ERP',
    description:
      'Adicionar 500 GB ao volume de dados do ERP e mover os logs do banco.\n\nPlano de retorno: restaurar o snapshot feito antes da janela.',
    ticketSubject: 'ERP fora do ar na obra Jardim Sul',
  },
  {
    client: 'vida',
    owner: 'rafael@osiris.test',
    risk: 'MEDIUM',
    status: 'PLANNED',
    approvalRequired: false,
    startsInDays: 1,
    hours: 2,
    title: 'Limpeza e arquivamento do servidor de arquivos',
    description:
      'Mover arquivos com mais de 5 anos para o armazenamento frio.\n\nPlano de retorno: copiar de volta a partir do arquivo.',
    ticketSubject: 'Servidor de arquivos sem espaço',
  },
  {
    client: 'aurora',
    owner: 'mariana@osiris.test',
    approver: 'luiza@aurora.test',
    risk: 'LOW',
    status: 'APPROVED',
    approvalRequired: true,
    startsInDays: 6,
    hours: 4,
    title: 'Atualização do Windows no laboratório',
    description:
      'Aplicar a atualização de recursos nos desktops do laboratório fora do horário de aula.\n\nPlano de retorno: desinstalar a atualização pelo menu de recuperação.',
  },
  {
    client: 'vida',
    owner: 'rafael@osiris.test',
    risk: 'LOW',
    status: 'EXECUTED',
    approvalRequired: false,
    startsInDays: -6,
    hours: 1,
    title: 'Troca do fusor da impressora da recepção',
    description:
      'Substituir o fusor da LaserJet da recepção.\n\nPlano de retorno: reinstalar o fusor antigo.',
  },
];

const ARTICLES = [
  {
    title: 'Como redefinir a senha do Microsoft 365',
    category: 'Contas',
    tags: ['microsoft 365', 'senha', 'e-mail'],
    contentMd:
      '## Quando usar\n\nO usuário esqueceu a senha ou ela expirou.\n\n## Passo a passo\n\n1. Acesse o centro de administração do Microsoft 365.\n2. Em **Usuários ativos**, localize a conta.\n3. Clique em **Redefinir senha** e marque *exigir troca no próximo acesso*.\n4. Entregue a senha temporária **pessoalmente ou por telefone** — nunca por e-mail.\n\n> Se a conta estiver bloqueada por tentativas, aguarde 15 minutos ou desbloqueie em **Entrar bloqueado**.',
  },
  {
    title: 'VPN não conecta fora do escritório',
    category: 'Rede',
    tags: ['vpn', 'acesso remoto'],
    contentMd:
      '## Sintoma\n\nO cliente VPN fica em "conectando" indefinidamente.\n\n## Verificações\n\n- O certificado do usuário está dentro da validade?\n- A versão do cliente é a homologada?\n- A rede de origem bloqueia a porta UDP da VPN (hotéis, aeroportos)?\n\n## Solução comum\n\nAtualizar o cliente e reemitir o certificado. Registre no chamado a versão instalada.',
  },
  {
    title: 'Impressora LaserJet com manchas na lateral',
    category: 'Impressoras',
    tags: ['impressora', 'hp', 'fusor'],
    contentMd:
      '## Causa provável\n\nFusor gasto ou toner com vazamento.\n\n## Procedimento\n\n1. Imprima a página de diagnóstico (segure o botão **OK** por 3 s).\n2. Se a faixa aparecer sempre no mesmo lugar, troque o **fusor**.\n3. Se variar, troque o **toner**.\n\nApós a troca, peça ao requisitante uma página de teste antes de resolver o chamado.',
  },
  {
    title: 'Backup noturno: o que fazer quando falhar',
    category: 'Backup',
    tags: ['backup', 'rotina'],
    contentMd:
      '## Checklist\n\n| Verificação | Como |\n|---|---|\n| Destino conectado | Ver se o disco/NAS aparece no servidor |\n| Espaço livre | Mínimo de 20% livre no destino |\n| Credenciais | Conta de serviço não expirada |\n\nDepois de corrigir, **rode o backup manualmente** e confirme o e-mail de sucesso.',
  },
  {
    title: 'Liberar acesso a pastas compartilhadas',
    category: 'Contas',
    tags: ['permissões', 'pastas'],
    contentMd:
      '## Regra\n\nAcesso só com pedido do responsável do setor, registrado no chamado.\n\n## Como\n\n1. Adicione o usuário ao **grupo** da pasta (nunca permissão direta).\n2. Prefira **leitura**; escrita só se pedida.\n3. Anote no chamado o grupo usado.',
  },
] as const;

export async function seedDemoData(
  prisma: PrismaClient,
  clientIds: ReadonlyMap<string, string>,
  passwordHash: string,
  now = new Date(),
): Promise<void> {
  const clientId = (key: ClientKey) => clientIds.get(key)!;

  for (const r of DEMO_REQUESTERS) {
    await prisma.user.upsert({
      where: { email: r.email },
      update: {},
      create: {
        name: r.name,
        email: r.email,
        role: 'REQUESTER',
        status: 'ACTIVE',
        passwordHash,
        clientId: clientId(r.client),
      },
    });
  }
  const users = new Map(
    (await prisma.user.findMany({ select: { id: true, email: true } })).map((u) => [u.email, u.id]),
  );
  const userId = (email: string) => users.get(email)!;

  const assetIds = await seedInventory(prisma, clientId, userId, now);
  await seedTickets(prisma, userId, assetIds, now);
  await seedChanges(prisma, clientId, userId, now);
  await seedArticles(prisma, userId);
  await seedOnCall(prisma, userId, now);
}

async function seedInventory(
  prisma: PrismaClient,
  clientId: (key: ClientKey) => string,
  userId: (email: string) => string,
  now: Date,
): Promise<Map<string, string>> {
  const assetIds = new Map<string, string>();
  if ((await prisma.asset.count()) > 0 || (await prisma.license.count()) > 0) return assetIds;

  const types = new Map<string, string>();
  for (const name of CATALOG.types) {
    const row = await prisma.assetType.upsert({ where: { name }, update: {}, create: { name } });
    types.set(name, row.id);
  }
  const manufacturers = new Map<string, string>();
  for (const name of CATALOG.manufacturers) {
    const row = await prisma.manufacturer.upsert({ where: { name }, update: {}, create: { name } });
    manufacturers.set(name, row.id);
  }
  const models = new Map<ModelKey, string>();
  for (const m of CATALOG.models) {
    const manufacturerId = manufacturers.get(m.manufacturer)!;
    const row = await prisma.assetModel.upsert({
      where: { manufacturerId_name: { manufacturerId, name: m.name } },
      update: {},
      create: { name: m.name, manufacturerId, typeId: types.get(m.type)! },
    });
    models.set(m.key, row.id);
  }

  for (const a of ASSETS) {
    const row = await prisma.asset.create({
      data: {
        clientId: clientId(a.client),
        modelId: models.get(a.model)!,
        ownerId: a.owner ? userId(a.owner) : null,
        name: a.name,
        serial: a.serial,
        status: a.maintenance ? 'MAINTENANCE' : 'IN_OPERATION',
        entryDate: dateIn(a.entryDays, now),
        expiryDate: a.expiryDays === undefined ? null : dateIn(a.expiryDays, now),
        archivedAt: a.archived ? new Date(now.getTime() - 30 * DAY) : null,
      },
    });
    assetIds.set(a.key, row.id);
  }

  for (const l of LICENSES) {
    await prisma.license.create({
      data: {
        clientId: clientId(l.client),
        modelId: models.get(l.model)!,
        name: l.name,
        serialKey: l.serialKey,
        quantity: l.quantity,
        entryDate: dateIn(l.entryDays, now),
        expiryDate: l.expiryDays === undefined ? null : dateIn(l.expiryDays, now),
        assets: { create: l.assets.map((key) => ({ assetId: assetIds.get(key)! })) },
      },
    });
  }
  return assetIds;
}

/** Só se houver apenas os 2 chamados do seed básico (ou nenhum). */
async function seedTickets(
  prisma: PrismaClient,
  userId: (email: string) => string,
  assetIds: ReadonlyMap<string, string>,
  now: Date,
): Promise<void> {
  if ((await prisma.ticket.count()) > 2) return;
  const statuses = await prisma.ticketStatus.findMany({ orderBy: { position: 'asc' } });
  const requesters = new Map(
    (
      await prisma.user.findMany({
        where: { role: 'REQUESTER' },
        select: { id: true, clientId: true },
      })
    ).map((u) => [u.id, u.clientId]),
  );

  for (const t of TICKETS) {
    const status =
      statuses.find((s) => s.name === t.statusName) ??
      statuses.find((s) => s.category === t.category)!;
    const createdAt = new Date(now.getTime() + t.createdDays * DAY);
    const finished = t.category === 'RESOLVED' || t.category === 'CLOSED';
    const resolvedAt = finished
      ? new Date(createdAt.getTime() + t.resolvedAfterHours! * HOUR)
      : null;
    const requesterId = userId(t.requester);
    const assigneeId = t.assignee ? userId(t.assignee) : null;
    const events = (t.events ?? []).map((e) => ({
      type: e.type,
      authorId: e.author === 'requester' ? requesterId : assigneeId,
      body: e.body,
      createdAt: new Date(createdAt.getTime() + e.afterHours * HOUR),
    }));
    const lastActivityAt = events.at(-1)?.createdAt ?? resolvedAt ?? createdAt;
    await prisma.ticket.create({
      data: {
        clientId: requesters.get(requesterId)!,
        requesterId,
        assigneeId,
        statusId: status.id,
        assetId: t.asset ? (assetIds.get(t.asset) ?? null) : null,
        subject: t.subject,
        description: t.description,
        priority: t.priority,
        createdAt,
        lastActivityAt,
        lastRequesterActivityAt: createdAt,
        resolvedAt,
        closedAt: t.category === 'CLOSED' ? resolvedAt : null,
        resolutionSeconds: resolvedAt
          ? Math.round((resolvedAt.getTime() - createdAt.getTime()) / 1000)
          : 0,
        openPeriodStartedAt: finished ? null : createdAt,
        events: { create: events },
      },
    });
  }
}

async function seedChanges(
  prisma: PrismaClient,
  clientId: (key: ClientKey) => string,
  userId: (email: string) => string,
  now: Date,
): Promise<void> {
  if ((await prisma.change.count()) > 0) return;
  for (const c of CHANGES) {
    const startsAt = new Date(now.getTime() + c.startsInDays * DAY);
    startsAt.setUTCHours(22, 0, 0, 0); // 19h em Brasília
    const endsAt = new Date(startsAt.getTime() + c.hours * HOUR);
    const createdAt = new Date(Math.min(now.getTime(), startsAt.getTime()) - 3 * DAY);
    const ownerId = userId(c.owner);
    const approverId = c.approver ? userId(c.approver) : null;
    const approverName = approverId
      ? (await prisma.user.findUniqueOrThrow({ where: { id: approverId } })).name
      : null;
    const events: {
      authorId: string | null;
      action: string;
      body: string | null;
      createdAt: Date;
    }[] = [{ authorId: ownerId, action: 'created', body: null, createdAt }];
    if (approverId && c.status !== 'PLANNED') {
      events.push({
        authorId: ownerId,
        action: 'approval_requested',
        body: approverName,
        createdAt: new Date(createdAt.getTime() + HOUR),
      });
    }
    if (c.status === 'APPROVED') {
      events.push({
        authorId: approverId,
        action: 'approved',
        body: null,
        createdAt: new Date(createdAt.getTime() + DAY),
      });
    }
    if (c.status === 'EXECUTED') {
      events.push({
        authorId: ownerId,
        action: 'executed',
        body: 'Executada sem intercorrências.',
        createdAt: endsAt,
      });
    }
    const ticket = c.ticketSubject
      ? await prisma.ticket.findFirst({
          where: { subject: c.ticketSubject },
          select: { id: true, number: true },
        })
      : null;
    if (ticket) {
      events.push({
        authorId: ownerId,
        action: 'ticket_linked',
        body: protocol(ticket.number),
        createdAt: new Date(createdAt.getTime() + 2 * HOUR),
      });
    }
    await prisma.change.create({
      data: {
        clientId: clientId(c.client),
        ownerId,
        approverId,
        title: c.title,
        description: c.description,
        risk: c.risk,
        status: c.status,
        approvalRequired: c.approvalRequired,
        startsAt,
        endsAt,
        approvedAt: c.status === 'APPROVED' ? new Date(createdAt.getTime() + DAY) : null,
        createdAt,
        events: { create: events },
        tickets: ticket ? { create: { ticketId: ticket.id } } : undefined,
      },
    });
  }
}

async function seedArticles(
  prisma: PrismaClient,
  userId: (email: string) => string,
): Promise<void> {
  if ((await prisma.kbArticle.count()) > 0) return;
  const authors = ['mariana@osiris.test', 'rafael@osiris.test'];
  for (const [index, a] of ARTICLES.entries()) {
    const authorId = userId(authors[index % authors.length]!);
    await prisma.kbArticle.create({
      data: { ...a, tags: [...a.tags], authorId, updatedById: authorId },
    });
  }
}

/** Plantões de exemplo (H29): esta noite e o próximo fim de semana, 19h–7h em Brasília. */
async function seedOnCall(
  prisma: PrismaClient,
  userId: (email: string) => string,
  now: Date,
): Promise<void> {
  if ((await prisma.onCallShift.count()) > 0) return;
  const at19 = (days: number) => {
    const d = new Date(now.getTime() + days * DAY);
    d.setUTCHours(22, 0, 0, 0); // 19h em Brasília
    return d;
  };
  const daysToFriday = (5 - new Date(now.getTime() - 3 * HOUR).getUTCDay() + 7) % 7 || 7;
  const shifts = [
    {
      startsAt: at19(0),
      endsAt: new Date(at19(0).getTime() + 12 * HOUR),
      members: ['mariana@osiris.test'],
      notes: 'Celular do plantão: ramal 200.',
    },
    {
      startsAt: at19(daysToFriday),
      endsAt: new Date(at19(daysToFriday).getTime() + 60 * HOUR),
      members: ['rafael@osiris.test', 'mariana@osiris.test'],
      notes: null,
    },
  ];
  for (const shift of shifts) {
    await prisma.onCallShift.create({
      data: {
        startsAt: shift.startsAt,
        endsAt: shift.endsAt,
        notes: shift.notes,
        createdById: userId('gerente@osiris.test'),
        members: { create: shift.members.map((email) => ({ userId: userId(email) })) },
      },
    });
  }
}
