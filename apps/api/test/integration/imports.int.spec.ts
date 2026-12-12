import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seed } from '../../prisma/seed';
import { runImport } from '../../src/cli/import';
import { withCnpjCheckDigits } from '../../src/common/validation/cnpj';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser, loginAs } from '../helpers/factories';
import { buildXlsx } from '../helpers/xlsx';

describe('H31: importação CSV/XLSX', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let mailer: MemoryMailer;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
    mailer = app.get(Mailer) as MemoryMailer;
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    await seed(prisma, { sampleData: false });
    mailer.clear();
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('clientes por CSV: cadastra as linhas válidas e devolve o relatório das inválidas', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST' });
    const existing = await createClient(prisma, 'Já Existe');
    const a = withCnpjCheckDigits('111222330001');
    // Linha 4: CNPJ como número do Excel, sem os zeros à esquerda.
    const zeros = withCnpjCheckDigits('012345670001');
    const csv = [
      'Nome;CNPJ;Logradouro;Observações',
      `Alfa Ltda.;${a.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')};Rua A, 1;Cliente novo`,
      `Beta;${existing.cnpj};;`,
      `Gama;${Number(zeros)};;`,
      `Delta;${a};;`,
      ';11111111111111;;',
      `"Épsilon; Filial";123;;`,
    ].join('\n');
    const res = await agent
      .post('/api/v1/imports/clients')
      .attach('file', Buffer.from(csv, 'utf8'), 'clientes.csv')
      .expect(200);
    expect(res.body).toEqual({
      kind: 'clients',
      total: 6,
      created: 2,
      errors: [
        { line: 3, message: 'Já existe um cliente com este CNPJ.' },
        { line: 5, message: 'CNPJ repetido no arquivo (linha 2).' },
        { line: 6, message: 'Informe o nome.' },
        { line: 7, message: 'CNPJ inválido. Confira os 14 números.' },
      ],
      warnings: [],
    });
    const alfa = await prisma.client.findUniqueOrThrow({ where: { cnpj: a } });
    expect(alfa).toMatchObject({ name: 'Alfa Ltda.', address: 'Rua A, 1', notes: 'Cliente novo' });
    expect(await prisma.client.count({ where: { cnpj: zeros } })).toBe(1);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'import.clients' } });
    expect(audit.summary).toEqual({ total: 6, created: 2, errors: 4 });

    // Sem permissão (requisitante) e arquivo inválido.
    const requester = await loginAs(app, prisma, { role: 'REQUESTER', clientId: existing.id });
    await requester.agent
      .post('/api/v1/imports/clients')
      .attach('file', Buffer.from(csv), 'clientes.csv')
      .expect(403);
    const bad = await agent
      .post('/api/v1/imports/clients')
      .attach('file', Buffer.from('cnpj\n1'), 'clientes.csv')
      .expect(422);
    expect(bad.body).toMatchObject({
      code: 'IMPORT_INVALID_FILE',
      message: 'Faltam colunas obrigatórias no cabeçalho: nome.',
    });
    await agent.post('/api/v1/imports/clients').expect(422);
  });

  it('requisitantes por XLSX: só clientes do escopo, não arquivados, e convite para cada um', async () => {
    const mine = await createClient(prisma, 'Meu Cliente');
    const other = await createClient(prisma, 'Outro Cliente');
    const archived = await createClient(prisma, 'Arquivado');
    await prisma.client.update({ where: { id: archived.id }, data: { archivedAt: new Date() } });
    await createUser(prisma, { role: 'REQUESTER', clientId: mine.id, email: 'ja@cliente.test' });
    const { user, agent } = await loginAs(app, prisma, { role: 'ANALYST', allClients: false });
    await prisma.userClient.createMany({
      data: [mine, archived].map((c) => ({ userId: user.id, clientId: c.id })),
    });
    const xlsx = buildXlsx([
      ['CNPJ do cliente', 'Nome', 'E-mail', 'Telefone'],
      [mine.cnpj, 'Ana Souza', 'Ana@Cliente.test', '(11) 9999-0000'],
      [other.cnpj, 'Fora do Escopo', 'fora@cliente.test', ''],
      [archived.cnpj, 'Arquivado', 'arq@cliente.test', ''],
      [mine.cnpj, 'Repetida', 'ana@cliente.test', ''],
      [mine.cnpj, 'Existente', 'ja@cliente.test', ''],
      [mine.cnpj, 'Sem Email', 'sem-arroba', ''],
      [Number(mine.cnpj), 'Bruno Lima', 'bruno@cliente.test', 11999990000],
    ]);
    const res = await agent
      .post('/api/v1/imports/requesters')
      .attach('file', xlsx, 'requisitantes.xlsx')
      .expect(200);
    expect(res.body).toMatchObject({ total: 7, created: 2, warnings: [] });
    expect(res.body.errors).toEqual([
      { line: 3, message: 'Cliente não encontrado para este CNPJ.' },
      { line: 4, message: 'Cliente arquivado: desarquive antes de importar requisitantes.' },
      { line: 5, message: 'E-mail repetido no arquivo (linha 2).' },
      { line: 6, message: 'Já existe um usuário com este e-mail.' },
      { line: 7, message: 'E-mail inválido.' },
    ]);
    const ana = await prisma.user.findUniqueOrThrow({ where: { email: 'ana@cliente.test' } });
    expect(ana).toMatchObject({
      role: 'REQUESTER',
      status: 'PENDING',
      clientId: mine.id,
      phone: '(11) 9999-0000',
    });
    expect(mailer.lastTo('ana@cliente.test')?.subject).toBe('Seu acesso ao Osiris');
    expect(mailer.lastTo('bruno@cliente.test')).toBeDefined();
    expect(mailer.sent).toHaveLength(2);
  });

  it('run import: mesma importação pela CLI, como Sistema, com relatório e código de saída', async () => {
    const client = await createClient(prisma, 'Cliente CLI');
    const dir = await mkdtemp(join(tmpdir(), 'osiris-import-'));
    const file = join(dir, 'requisitantes.csv');
    await writeFile(
      file,
      `cnpj_cliente,nome,email\n${client.cnpj},Carla Dias,carla@cli.test\n${client.cnpj},X,x\n`,
    );

    expect(await runImport(app, ['clientes'])).toMatchObject({
      ok: false,
      message: expect.stringContaining('Uso: run import'),
    });
    expect(await runImport(app, ['requisitantes', join(dir, 'nao-existe.csv')])).toMatchObject({
      ok: false,
      message: expect.stringContaining('Arquivo não encontrado'),
    });
    const result = await runImport(app, ['Requisitantes', file]);
    expect(result).toEqual({
      ok: false,
      message: [
        '1 de 2 requisitantes cadastrados.',
        'Cada requisitante cadastrado recebeu o convite por e-mail.',
        '  Linha 3: Informe o nome.',
      ].join('\n'),
    });
    const carla = await prisma.user.findUniqueOrThrow({ where: { email: 'carla@cli.test' } });
    expect(carla).toMatchObject({ createdById: null, status: 'PENDING', clientId: client.id });
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'import.requesters' },
    });
    expect(audit).toMatchObject({ actorId: null, actorType: 'SYSTEM' });
    expect(mailer.lastTo('carla@cli.test')).toBeDefined();
  });
});
