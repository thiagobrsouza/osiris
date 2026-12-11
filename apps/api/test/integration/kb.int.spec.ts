import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { createTestApp } from '../helpers/create-test-app';
import { createTestPrisma, resetDatabase } from '../helpers/database';
import { loginAs } from '../helpers/factories';

describe('H26: base de conhecimento', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createTestPrisma();
    app = await createTestApp();
  });
  beforeEach(() => resetDatabase(prisma));
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('publica, busca em português sem acentos por título, conteúdo e tags, ordena por relevância', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST', name: 'Ana' });
    const post = (body: object) => agent.post('/api/v1/kb').send(body).expect(201);
    const vpn = (
      await post({
        title: 'Conexão VPN não autentica',
        contentMd:
          '# Sintoma\nO cliente **FortiClient** recusa a senha.\n\n## Solução\nRenove o certificado.',
        category: 'Rede',
        tags: ['VPN', 'fortinet', 'vpn'],
      })
    ).body;
    expect(vpn).toMatchObject({
      tags: ['vpn', 'fortinet'],
      author: { name: 'Ana' },
      updatedBy: { name: 'Ana' },
    });
    await post({
      title: 'Impressora não imprime frente e verso',
      contentMd: 'Configure o duplex no driver. Se a conexão cair, reinicie o spooler.',
      category: 'Impressão',
      tags: ['impressora'],
    });
    await post({
      title: 'Trocar senha do e-mail',
      contentMd: 'Acesse o portal e altere a senha. Não reutilize senhas antigas.',
      category: 'Contas',
    });

    const search = async (q: string, extra = '') =>
      (await agent.get(`/api/v1/kb?search=${encodeURIComponent(q)}${extra}`).expect(200)).body;

    // Sem acento e no plural: "conexao" acha "Conexão" (título pesa mais que o conteúdo).
    let found = await search('conexao');
    expect(found.items.map((a: { title: string }) => a.title)).toEqual([
      'Conexão VPN não autentica',
      'Impressora não imprime frente e verso',
    ]);
    expect(found.items[0].excerpt).toBe(
      'Sintoma O cliente FortiClient recusa a senha. Solução Renove o certificado.',
    );
    // Prefixo e flexão: "impres" acha "Impressora"; "certificados" acha "certificado".
    expect((await search('impres')).total).toBe(1);
    expect((await search('certificados')).items[0].id).toBe(vpn.id);
    // Tag e categoria entram na busca; filtros exatos também.
    expect((await search('fortinet')).total).toBe(1);
    expect((await search('senha', '&category=contas')).total).toBe(1);
    expect((await agent.get('/api/v1/kb?tag=vpn').expect(200)).body.total).toBe(1);
    // Todas as palavras precisam aparecer; sintaxe de tsquery não quebra a busca.
    expect((await search('senha impressora')).total).toBe(0);
    expect((await search("vpn & ! | :* ('")).total).toBe(1);

    found = (await agent.get('/api/v1/kb').expect(200)).body;
    expect(found.total).toBe(3);
    expect(found.categories).toEqual([
      { name: 'Contas', count: 1 },
      { name: 'Impressão', count: 1 },
      { name: 'Rede', count: 1 },
    ]);

    // Edição atualiza a busca (trigger) e quem editou.
    const { agent: other } = await loginAs(app, prisma, { role: 'MANAGER', name: 'Gil' });
    const edited = (
      await other
        .patch(`/api/v1/kb/${vpn.id}`)
        .send({ title: 'Acesso remoto não autentica' })
        .expect(200)
    ).body;
    expect(edited).toMatchObject({ author: { name: 'Ana' }, updatedBy: { name: 'Gil' } });
    expect((await search('remoto')).total).toBe(1);
    expect((await search('conexao')).total).toBe(1);
  });

  it('conteúdo guardado como Markdown; validação; só gerente/admin excluem; requisitante sem acesso', async () => {
    const { agent } = await loginAs(app, prisma, { role: 'ANALYST' });
    const bad = await agent
      .post('/api/v1/kb')
      .send({ title: 'x', contentMd: 'curto', category: '' })
      .expect(400);
    expect(bad.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'category',
      'contentMd',
      'title',
    ]);
    const article = (
      await agent
        .post('/api/v1/kb')
        .send({
          title: 'Artigo com HTML',
          contentMd: 'Texto <script>alert(1)</script> [x](javascript:alert(1))',
          category: 'Teste',
        })
        .expect(201)
    ).body;
    // A API devolve o Markdown como foi escrito; a tela é que exibe sanitizado (sem HTML bruto).
    expect((await agent.get(`/api/v1/kb/${article.id}`).expect(200)).body.contentMd).toContain(
      '<script>',
    );

    await agent.delete(`/api/v1/kb/${article.id}`).expect(403);
    const { agent: requester } = await loginAs(app, prisma, { role: 'REQUESTER' });
    await requester.get('/api/v1/kb').expect(403);
    const { agent: manager } = await loginAs(app, prisma, { role: 'MANAGER' });
    await manager.delete(`/api/v1/kb/${article.id}`).expect(204);
    await agent.get(`/api/v1/kb/${article.id}`).expect(404);
    expect(await prisma.auditLog.count({ where: { action: { startsWith: 'kb.' } } })).toBe(2);
  });
});
