# 06. Banco de dados

> Onde e como os dados são guardados. As entidades listadas aqui viram o modelo de dados inicial.

## Banco de dados principal

PostgreSQL

## ORM ou acesso a dados

Prisma

## Entidades principais e seus dados

- Cliente: nome, cnpj, logradouro, notas
- Requisitante: nome, email, telefone, status
- Tipo: nome, notas
- Fabricante: nome, notas
- Modelo: nome, fabricante, tipo, notas
- Ativo: nome, cliente, modelo, data_entrada, data_expiração, notas
- Licença: nome, número de série, quantidade, modleo, data_entrada, data_expiração, notas
- Chamados: solicitante, assunto, urgência, notas, analista
- Usuários: nome, e-mail, senha, perfil, status

**Ajustes decididos (ver ADRs):**
- Requisitante e Usuário são a mesma entidade `User` com perfil REQUESTER, `clientId` e telefone (ADR-004).
- Cliente ganha "informações adicionais" chave/valor (ADR-019).
- Licença ganha `clientId`; ativo ganha responsável opcional; ambos ganham `archivedAt`; associação ativo ↔ licença (N:N) controla a quantidade disponível (ADR-018).
- Chamado ganha protocolo `INC-<n>`, cliente, descrição, prioridade, ativo vinculado opcional, status configurável, interações (respostas públicas e notas internas), histórico de mudanças e tempos de resolução (ADR-029, ADR-031).
- Ativo ganha patrimônio `AST-<n>`, serial, status (Em operação, Manutenção); GMUD ganha código `GMUD-<n>`, risco e aprovação opcional do requisitante (ADR-030, ADR-031).
- Cliente e usuário podem ser arquivados (ADR-027).
- Novas entidades: status e regras de chamado, artigo da KB, GMUD, sessão, token de API, convite/código de recuperação, configuração, auditoria (ADR-006/008/011/030).
- Diagrama `erDiagram` completo: Fase 2 (`.ohana/plano.md`), replicado aqui antes das migrações.

## Versionar o banco com migrações?

Sim (recomendado)

## Cache

Não precisa agora

## Fila / mensageria

Não precisa agora

## Armazenamento de arquivos (uploads)

Não há uploads

## Volume de dados esperado

Até 5 mil registros no primeiro ano (simultaneamente são pouquissimos)

## Backup e retenção

Não preciso de backup

## Diretrizes para o agente

- Documente o modelo de dados (diagrama Mermaid erDiagram) em .ohana/specs/06-dados.md antes de criar as migrações.
- Toda mudança de esquema deve ser feita por migração versionada, nunca alterando o banco manualmente.
