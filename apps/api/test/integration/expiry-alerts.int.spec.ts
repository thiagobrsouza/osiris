import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { ExpiryAlertsJob } from '../../src/modules/expiry-alerts/expiry-alerts.job';
import { Mailer, MemoryMailer } from '../../src/modules/notifications/mailer';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { createClient, createUser } from '../helpers/factories';

/** 10/03/2027 09:00 em Brasília. */
const NOW = new Date('2027-03-10T12:00:00Z');
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('H25: alertas de vencimento', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let mailer: MemoryMailer;
  let job: ExpiryAlertsJob;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
    mailer = app.get(Mailer) as MemoryMailer;
    job = app.get(ExpiryAlertsJob);
  });
  beforeEach(async () => {
    await resetDatabase(prisma);
    mailer.clear();
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function setup() {
    const type = await prisma.assetType.create({ data: { name: 'Notebook' } });
    const maker = await prisma.manufacturer.create({ data: { name: 'Dell' } });
    const model = await prisma.assetModel.create({
      data: { name: 'Latitude', manufacturerId: maker.id, typeId: type.id },
    });
    const vida = await createClient(prisma, 'Vida Plena');
    const horizonte = await createClient(prisma, 'Horizonte');
    const asset = (clientId: string, name: string, expiry: string, archived = false) =>
      prisma.asset.create({
        data: {
          clientId,
          modelId: model.id,
          name,
          entryDate: day('2026-01-01'),
          expiryDate: day(expiry),
          archivedAt: archived ? new Date() : null,
        },
      });
    const license = (clientId: string, name: string, expiry: string) =>
      prisma.license.create({
        data: {
          clientId,
          modelId: model.id,
          name,
          quantity: 5,
          entryDate: day('2026-01-01'),
          expiryDate: day(expiry),
        },
      });
    // Analista só da Vida Plena; gerente com todos os clientes; requisitante nunca recebe.
    const analyst = await createUser(prisma, {
      role: 'ANALYST',
      allClients: false,
      email: 'ana@osiris.test',
      name: 'Ana',
    });
    await prisma.userClient.create({ data: { userId: analyst.id, clientId: vida.id } });
    await createUser(prisma, { role: 'MANAGER', email: 'gil@osiris.test', name: 'Gil' });
    await createUser(prisma, { role: 'MANAGER', status: 'INACTIVE', email: 'inativo@osiris.test' });
    await createUser(prisma, { role: 'REQUESTER', clientId: vida.id, email: 'req@osiris.test' });
    await createUser(prisma, { role: 'ADMIN', email: 'adm@osiris.test' });
    return { vida, horizonte, asset, license };
  }

  it('um e-mail por destinatário com a lista do dia; respeita clientes, perfis, arquivados e janela', async () => {
    const { vida, horizonte, asset, license } = await setup();
    await asset(vida.id, 'NB-01', '2027-04-05'); // 26 dias: primeiro aviso
    await license(vida.id, 'Microsoft 365', '2027-03-15'); // 5 dias: reforço final direto
    await asset(horizonte.id, 'NB-H1', '2027-03-20'); // 10 dias: primeiro aviso, outro cliente
    await asset(vida.id, 'NB-ARQ', '2027-03-12', true); // arquivado
    await asset(vida.id, 'NB-LONGE', '2027-05-30'); // fora da janela
    await asset(vida.id, 'NB-VENCIDO', '2027-03-01'); // já vencido

    expect(await job.runAt(NOW)).toEqual({ items: 3, emails: 2 });
    expect(mailer.sent.map((m) => m.to).sort()).toEqual(['ana@osiris.test', 'gil@osiris.test']);

    const ana = mailer.lastTo('ana@osiris.test')!;
    expect(ana.subject).toBe('Vencimentos próximos: 2 itens');
    expect(ana.text).toContain('Olá, Ana.');
    expect(ana.text).toContain(
      '[Reforço] Licença · Microsoft 365 · Vida Plena · 15/03/2027 (vence em 5 dias)',
    );
    expect(ana.text).toMatch(
      /Garantia · AST-\d{4} NB-01 · Vida Plena · 05\/04\/2027 \(vence em 26 dias\)/,
    );
    expect(ana.text).not.toContain('NB-H1');
    expect(ana.text.indexOf('Microsoft 365')).toBeLessThan(ana.text.indexOf('NB-01'));

    const gil = mailer.lastTo('gil@osiris.test')!;
    expect(gil.text).toContain('NB-H1');
    for (const name of ['NB-ARQ', 'NB-LONGE', 'NB-VENCIDO']) expect(gil.text).not.toContain(name);

    const notices = await prisma.expiryNotice.findMany({ orderBy: { mark: 'asc' } });
    expect(notices.map((n) => n.mark).sort()).toEqual(['FINAL', 'FIRST', 'FIRST']);
  });

  it('não repete o mesmo marco; manda o reforço quando chega a vez; renovação gera novos avisos', async () => {
    const { vida, asset } = await setup();
    const nb = await asset(vida.id, 'NB-01', '2027-03-30'); // 20 dias

    expect((await job.runAt(NOW)).items).toBe(1);
    mailer.clear();
    expect(await job.runAt(NOW)).toEqual({ items: 0, emails: 0 });
    expect(await job.runAt(new Date('2027-03-15T12:00:00Z'))).toEqual({ items: 0, emails: 0 });
    expect(mailer.sent).toHaveLength(0);

    // 23/03: faltam 7 dias → reforço final.
    expect((await job.runAt(new Date('2027-03-23T12:00:00Z'))).items).toBe(1);
    expect(mailer.lastTo('ana@osiris.test')!.subject).toBe(
      'Vencimento próximo: garantia AST-' + String(nb.number).padStart(4, '0') + ' NB-01',
    );
    mailer.clear();
    expect((await job.runAt(new Date('2027-03-25T12:00:00Z'))).items).toBe(0);

    // Garantia renovada: a nova data recomeça os marcos.
    await prisma.asset.update({ where: { id: nb.id }, data: { expiryDate: day('2027-04-20') } });
    expect((await job.runAt(new Date('2027-03-25T12:00:00Z'))).items).toBe(1);
    expect(await prisma.expiryNotice.count()).toBe(3);
  });

  it('prazos e destinatários configurados: só admins + e-mail extra, garantia com 60/15 dias', async () => {
    const { vida, asset, license } = await setup();
    await prisma.setting.create({
      data: {
        key: 'alerts',
        value: {
          licenses: { first: 30, final: 7 },
          assets: { first: 60, final: 15 },
          recipients: {
            managers: false,
            analysts: false,
            admins: true,
            extraEmails: ['compras@empresa.test'],
          },
        },
      },
    });
    await asset(vida.id, 'NB-01', '2027-05-01'); // 52 dias: dentro de 60
    await license(vida.id, 'Adobe', '2027-04-25'); // 46 dias: fora de 30

    expect(await job.runAt(NOW)).toEqual({ items: 1, emails: 2 });
    expect(mailer.sent.map((m) => m.to).sort()).toEqual([
      'adm@osiris.test',
      'compras@empresa.test',
    ]);
    expect(mailer.lastTo('compras@empresa.test')!.text).toContain('Olá.');
    expect(mailer.lastTo('compras@empresa.test')!.text).not.toContain('Adobe');
  });

  it('item sem destinatário fica pendente e avisa quando alguém passa a receber', async () => {
    const { horizonte, asset } = await setup();
    await prisma.user.updateMany({ where: { role: 'MANAGER' }, data: { status: 'INACTIVE' } });
    await asset(horizonte.id, 'NB-H1', '2027-03-25');
    expect(await job.runAt(NOW)).toEqual({ items: 0, emails: 0 });
    await prisma.user.updateMany({
      where: { email: 'gil@osiris.test' },
      data: { status: 'ACTIVE' },
    });
    expect(await job.runAt(NOW)).toEqual({ items: 1, emails: 1 });
  });
});
