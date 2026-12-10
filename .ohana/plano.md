# Plano técnico: Osiris

> Fase 2 do `PROMPT-INICIAL.md`. Base: specs aprovadas em 2026-12-10 e ADR-001 a ADR-031.
> Status: **aprovado pelo responsável em 2026-12-10**.

## 1. Arquitetura

```mermaid
flowchart LR
  subgraph Usuarios
    B[Navegador<br/>analistas, gerentes, admin, requisitantes]
    X[Sistemas externos<br/>Zabbix, 3CX - futuro]
  end

  subgraph Servidor["Servidor interno (Docker)"]
    C[Caddy<br/>HTTPS Let's Encrypt<br/>CSP / HSTS]
    W[web<br/>Next.js]
    A[api<br/>NestJS<br/>REST /api/v1 + OpenAPI]
    J[[jobs agendados<br/>dentro da api]]
    D[(PostgreSQL)]
  end

  subgraph Email["E-mail da empresa"]
    S[SMTP<br/>envio]
    I[IMAP<br/>caixa de chamados]
  end

  B -->|HTTPS| C
  X -->|HTTPS + token de API| C
  C -->|/| W
  C -->|/api| A
  W -.->|SSR: chamadas internas| A
  A --> D
  A --> J
  J --> D
  A -->|adapter Mailer| S
  J -->|adapter Inbox, a cada 1 min| I
```

- **web** renderiza as telas; o navegador chama a API pelo mesmo domínio (`/api`), com cookie de sessão `httpOnly`. Em dev, o Next reescreve `/api` para a API (sem Caddy).
- **api** concentra regras de negócio, autorização e isolamento por cliente. Camadas: controller (fino) → service (regras) → repository (Prisma, sempre com filtro de escopo).
- **jobs** (`@nestjs/schedule` + advisory lock no PostgreSQL): automação de chamados (15 min), leitura IMAP (1 min), alertas de vencimento (diário, 07:00 America/Sao_Paulo), limpeza de auditoria e sessões (diário).
- **Adapters** (spec 07): `Mailer` (SMTP real / memória nos testes / Mailpit em dev) e `Inbox` (IMAP real / falso). Integrações futuras (Zabbix, 3CX) entram como novos módulos atrás de adapters, sem mudar o núcleo.
- **Dev local (docker compose):** `db`, `db-test` (tmpfs, porta 5433), `mailpit` (SMTP 1025, interface 8025), `api`, `web`. **Produção:** `db`, `api`, `web`, `caddy`.

## 2. Estrutura de pastas

```
osiris/
├─ apps/
│  ├─ api/                        NestJS
│  │  ├─ prisma/
│  │  │  ├─ schema.prisma         modelo de dados (fonte do esquema)
│  │  │  ├─ migrations/           migrações versionadas
│  │  │  └─ seed.ts               dados de exemplo (clientes, usuários, chamados...)
│  │  ├─ src/
│  │  │  ├─ main.ts               bootstrap: helmet, cookies, CSRF, pipes, OpenAPI
│  │  │  ├─ app.module.ts
│  │  │  ├─ config/               leitura e validação do .env (zod); a API não sobe se faltar algo
│  │  │  ├─ common/               guards (sessão, token, permissão), decorators, filtro de erros,
│  │  │  │                        paginação, crypto (AES-GCM, hash), escopo de cliente, relógio
│  │  │  ├─ prisma/               PrismaService
│  │  │  ├─ jobs/                 agendador + trava (advisory lock)
│  │  │  └─ modules/
│  │  │     ├─ health/            /health e /health/ready
│  │  │     ├─ auth/              login, sessão, MFA, convite, recuperação de senha
│  │  │     ├─ users/             usuários internos e requisitantes
│  │  │     ├─ clients/           clientes e informações adicionais
│  │  │     ├─ tickets/           chamados, interações, fluxo, automação, e-mail de entrada
│  │  │     ├─ catalog/           tipos, fabricantes, modelos
│  │  │     ├─ assets/            ativos
│  │  │     ├─ licenses/          licenças e vínculo com ativos
│  │  │     ├─ changes/           GMUDs e aprovação
│  │  │     ├─ kb/                base de conhecimento
│  │  │     ├─ dashboard/         agregados do dashboard
│  │  │     ├─ settings/          configurações (alerta/SMTP/IMAP, tickets, segurança)
│  │  │     ├─ notifications/     Mailer, Inbox, modelos de e-mail, alertas de vencimento
│  │  │     ├─ audit/             registro e consulta (retenção 7 dias)
│  │  │     └─ api-tokens/        tokens de integração
│  │  │        (cada módulo: *.controller.ts, *.service.ts, *.repository.ts, dto/, *.spec.ts)
│  │  ├─ test/
│  │  │  ├─ integration/          *.int.spec.ts contra o PostgreSQL db-test
│  │  │  └─ helpers/              fábrica de dados, login de teste, app de teste
│  │  ├─ Dockerfile               multi-stage, não-root, healthcheck
│  │  └─ vitest.config.ts
│  └─ web/                        Next.js (App Router)
│     ├─ src/
│     │  ├─ app/
│     │  │  ├─ (public)/          login, recuperar senha, ativar conta
│     │  │  ├─ (internal)/        dashboard, chamados, ativos, licenças, GMUDs, clientes, kb, settings
│     │  │  ├─ portal/            área do requisitante
│     │  │  └─ _design/           catálogo de componentes (só em dev)
│     │  ├─ components/
│     │  │  ├─ ui/                componentes base (shadcn/ui tematizados)
│     │  │  └─ layout/            shell: barra lateral, cabeçalho, abas de configurações
│     │  ├─ features/             componentes por domínio (tickets, assets, ...)
│     │  ├─ lib/                  cliente da API, sessão, formatação pt-BR, permissões
│     │  ├─ messages/pt-BR.ts     todos os textos da interface
│     │  └─ styles/tokens.css     tokens de design (claro e escuro)
│     ├─ Dockerfile
│     └─ vitest.config.ts
├─ assets/brand/logo.svg          logo (placeholder até o definitivo)
├─ docker/caddy/Caddyfile         proxy de produção
├─ docs/design/                   telas de referência (Stitch) e design system
├─ docker-compose.yml             ambiente de desenvolvimento
├─ docker-compose.prod.yml        produção
├─ run.sh · run.ps1 · run.cmd     CLI do projeto
├─ .env.example · .nvmrc · .gitattributes · .gitignore
├─ eslint.config.mjs · .prettierrc
├─ CHANGELOG.md · README.md
└─ package.json                   workspaces + scripts chamados pela CLI
```

## 3. Modelo de dados

Convenções: ids `uuid`; datas `timestamptz` em UTC; códigos humanos (`INC-`, `AST-`, `GMUD-`) vêm de sequências do PostgreSQL; `clientId` em toda entidade de cliente (isolamento, ADR-003); exclusões físicas só onde a matriz permite, o resto é arquivamento.

```mermaid
erDiagram
  CLIENT ||--o{ USER : "requisitantes"
  USER }o--o{ CLIENT : "analista associado (USER_CLIENT)"
  CLIENT ||--o{ TICKET : ""
  CLIENT ||--o{ ASSET : ""
  CLIENT ||--o{ LICENSE : ""
  CLIENT ||--o{ CHANGE : ""
  USER ||--o{ SESSION : ""
  USER ||--o{ USER_TOKEN : "convite / recuperação"
  USER ||--o{ MFA_RECOVERY_CODE : ""
  USER ||--o{ TICKET : "requisitante"
  USER |o--o{ TICKET : "analista responsável"
  TICKET_STATUS ||--o{ TICKET : ""
  TICKET ||--o{ TICKET_EVENT : "histórico"
  ASSET |o--o{ TICKET : "ativo vinculado"
  ASSET_TYPE ||--o{ MODEL : ""
  MANUFACTURER ||--o{ MODEL : ""
  MODEL ||--o{ ASSET : ""
  MODEL ||--o{ LICENSE : ""
  USER |o--o{ ASSET : "responsável"
  ASSET ||--o{ ASSET_LICENSE : ""
  LICENSE ||--o{ ASSET_LICENSE : ""
  CHANGE ||--o{ CHANGE_EVENT : "histórico"
  CHANGE }o--o{ TICKET : "CHANGE_TICKET"
  USER ||--o{ CHANGE : "analista / aprovador"
  USER ||--o{ KB_ARTICLE : "autor"
  API_TOKEN }o--o{ CLIENT : "API_TOKEN_CLIENT"

  CLIENT {
    uuid id PK
    string name
    string cnpj UK
    string address
    text notes
    jsonb extraInfo "lista chave/valor"
    timestamptz archivedAt
  }
  USER {
    uuid id PK
    string name
    string email UK
    string phone
    string passwordHash "argon2id"
    enum role "ADMIN MANAGER ANALYST REQUESTER"
    enum status "PENDING ACTIVE INACTIVE ARCHIVED ANONYMIZED"
    uuid clientId FK "só requisitante"
    bool allClients "analista vê todos"
    bytes mfaSecretEnc "AES-GCM"
    bool mfaEnabled
    bool mfaRequired
    int failedLogins
    timestamptz lockedUntil
  }
  SESSION {
    uuid id PK
    uuid userId FK
    string tokenHash UK
    bool mfaPending
    timestamptz lastSeenAt
    timestamptz expiresAt
    string ip
  }
  USER_TOKEN {
    uuid id PK
    uuid userId FK
    enum type "INVITE PASSWORD_RESET"
    string tokenHash
    int attempts
    timestamptz expiresAt
    timestamptz usedAt
  }
  MFA_RECOVERY_CODE {
    uuid id PK
    uuid userId FK
    string codeHash
    timestamptz usedAt
  }
  TICKET_STATUS {
    uuid id PK
    string name
    string color
    enum category "OPEN IN_PROGRESS WAITING_REQUESTER RESOLVED CLOSED"
    bool system "Aberto é fixo"
    bool active
    int position
  }
  TICKET {
    uuid id PK
    int number UK "INC-n"
    uuid clientId FK
    uuid requesterId FK
    uuid assigneeId FK
    uuid statusId FK
    uuid assetId FK
    string subject
    text description
    enum priority "LOW MEDIUM HIGH CRITICAL"
    int version "controle de concorrência"
    timestamptz lastRequesterActivityAt
    timestamptz lastActivityAt
    int automationStage
    timestamptz resolvedAt
    timestamptz closedAt
    int resolutionSeconds "soma dos períodos"
  }
  TICKET_EVENT {
    uuid id PK
    uuid ticketId FK
    uuid authorId FK "nulo = sistema"
    enum type "REPLY NOTE CHANGE SYSTEM REMINDER"
    enum channel "WEB EMAIL API SYSTEM"
    text body
    jsonb changes "de/para"
    string emailMessageId UK "dedupe IMAP"
  }
  ASSET_TYPE {
    uuid id PK
    string name UK
    text notes
  }
  MANUFACTURER {
    uuid id PK
    string name UK
    text notes
  }
  MODEL {
    uuid id PK
    string name "único por fabricante"
    uuid manufacturerId FK
    uuid typeId FK
    text notes
  }
  ASSET {
    uuid id PK
    int number UK "AST-n"
    uuid clientId FK
    uuid modelId FK
    uuid ownerId FK
    string name "hostname"
    string serial
    enum status "IN_OPERATION MAINTENANCE"
    date entryDate
    date expiryDate "garantia"
    text notes
    timestamptz archivedAt
  }
  LICENSE {
    uuid id PK
    uuid clientId FK
    uuid modelId FK
    string name
    string serialKey
    int quantity
    date entryDate
    date expiryDate
    text notes
    timestamptz archivedAt
  }
  ASSET_LICENSE {
    uuid assetId PK
    uuid licenseId PK
  }
  EXPIRY_NOTICE {
    uuid id PK
    enum itemType "ASSET LICENSE"
    uuid itemId
    enum mark "FIRST FINAL"
    date expiryDate
  }
  CHANGE {
    uuid id PK
    int number UK "GMUD-n"
    uuid clientId FK
    uuid ownerId FK
    uuid approverId FK
    string title
    text description "inclui plano de retorno"
    enum risk "LOW MEDIUM HIGH CRITICAL"
    enum status "PLANNED AWAITING_APPROVAL APPROVED EXECUTED CANCELED"
    timestamptz startsAt
    timestamptz endsAt
    timestamptz approvedAt
  }
  CHANGE_EVENT {
    uuid id PK
    uuid changeId FK
    uuid authorId FK
    string action
    text body
  }
  KB_ARTICLE {
    uuid id PK
    uuid authorId FK
    string title
    text contentMd
    string category
    string[] tags
    tsvector search "português, sem acentos"
  }
  SETTING {
    string key PK "ticketFlow, alerts, smtp, imap, security"
    jsonb value
    bytes secretEnc "senhas SMTP/IMAP"
  }
  API_TOKEN {
    uuid id PK
    string name
    string prefix
    string tokenHash UK
    string[] scopes
    bool allClients
    timestamptz expiresAt
    timestamptz revokedAt
    timestamptz lastUsedAt
  }
  AUDIT_LOG {
    uuid id PK
    uuid actorId "usuário ou token"
    enum actorType "USER API_TOKEN SYSTEM"
    string action
    string entity
    string entityId
    string ip
    jsonb summary "sem dados sensíveis"
    timestamptz createdAt "apagado após 7 dias"
  }
```

Os timestamps `createdAt`/`updatedAt` existem em todas as tabelas e foram omitidos do diagrama. `available` da licença = `quantity − count(ASSET_LICENSE)`, calculado em transação com bloqueio da linha da licença (evita vender a mesma licença duas vezes).

## 4. Contratos

Base `/api/v1`, JSON, documentado em OpenAPI (`/api/docs`). Autenticação: cookie de sessão + cabeçalho `X-CSRF-Token` (navegador) ou `Authorization: Bearer <token de API>`. Listas: `?page=&pageSize=&q=&sort=` → `{ items, page, pageSize, total }`.

**Erros** (formato único, `application/problem+json`): `{ status, code, message, fields?: [{ field, message }] }`.
`400` validação · `401` não autenticado · `403` sem permissão · `404` não existe ou fora do escopo · `409` conflito (duplicado, versão desatualizada) · `422` regra de negócio · `429` limite de tentativas · `500` erro interno (sem detalhes).

| Método | Caminho | Entrada | Saída | Erros específicos | Histórias |
|---|---|---|---|---|---|
| GET | `/health`, `/health/ready` | — | `{ status }` | 503 banco fora | — |
| POST | `/auth/login` | email, password | `{ user }` ou `{ mfaRequired: true }` | 401, 429 | H01 |
| POST | `/auth/mfa/verify` | code \| recoveryCode | `{ user }` | 401, 429 | H04 |
| POST | `/auth/logout` | — | 204 | — | H01 |
| GET | `/auth/me` | — | usuário + permissões | 401 | — |
| POST | `/auth/password/forgot` | email | 202 (sempre) | 429 | H02 |
| POST | `/auth/password/reset` | email, code, newPassword | 204 | 422 código inválido | H02 |
| POST | `/auth/invite/accept` | token, password | `{ user }` | 422 expirado | H03 |
| POST | `/me/mfa/setup` · `/me/mfa/enable` · `/me/mfa/disable` | código, senha | QR/segredo, códigos de recuperação | 422 | H04 |
| PATCH | `/me` · POST `/me/password` | nome, telefone / senha atual e nova | usuário | 422 | H04 |
| GET/POST/PATCH | `/users` · `/users/:id` | nome, email, role, status, clientIds, allClients, mfaRequired | usuário | 409 e-mail | H05 |
| POST | `/users/:id/invite` · `/users/:id/mfa/reset` · `/users/:id/anonymize` | — | 204 | 422 último admin | H03, H05, H08 |
| GET/POST/PATCH/DELETE | `/clients` · `/clients/:id` · `/clients/:id/archive` | nome, cnpj, address, notes, extraInfo | cliente | 409 CNPJ, 422 em uso | H06 |
| GET/POST/PATCH | `/clients/:id/requesters` · `/requesters/:id` | nome, email, telefone, sendInvite | usuário | 409 | H07 |
| GET/POST | `/tickets` | filtros / subject, description, priority, requesterId?, assetId? | lista / ticket | 400 | H09, H10, H14 |
| GET/PATCH/DELETE | `/tickets/:id` | campos + `version` | ticket | 404, 409 versão | H15 |
| GET/POST | `/tickets/:id/events` | body, type (REPLY \| NOTE) | evento | 403 NOTE p/ requisitante | H11, H15 |
| POST | `/tickets/:id/close` · `/tickets/:id/reopen` | reason | ticket | 422 prazo vencido | H12 |
| GET/PUT | `/settings/ticket-flow` · `/ticket-statuses` | etapas, dias, status | configuração | 400 | H18 |
| GET/PUT | `/settings/alerts` · `/settings/email` · `POST /settings/email/test` | prazos, destinatários / SMTP, IMAP | configuração | 422 SMTP | H20, H25 |
| GET/PUT | `/settings/security` | política de senha, sessão, bloqueio | configuração | 403 não admin | H20 |
| CRUD | `/asset-types` · `/manufacturers` · `/models` | nome, notas, vínculos | item | 409, 422 em uso | H22 |
| CRUD | `/assets` · POST `/assets/:id/archive` | campos do ativo | ativo | 422 datas | H23 |
| CRUD | `/licenses` · POST `/licenses/:id/assets` · DELETE `/licenses/:id/assets/:assetId` | campos / assetIds[] | licença com disponível | 422 sem saldo, outro cliente | H24 |
| CRUD | `/changes` · POST `/changes/:id/request-approval` · `/approve` · `/reject` · `/execute` · `/cancel` | campos / approverId, motivo | GMUD | 422 transição inválida | H27 |
| GET | `/portal/changes/:id` · POST `/portal/changes/:id/approve` · `/reject` | motivo | GMUD | 404 | H27 |
| CRUD | `/kb/articles` (`?q=` busca) | título, Markdown, categoria, tags | artigo | — | H26 |
| GET | `/dashboard` | período | agregados | — | — |
| GET | `/audit` | filtros | lista | 403 | H19 |
| GET/POST/DELETE | `/api-tokens` | nome, escopos, clientes, expiração | token (só na criação) | 403 | H21 |

E-mail de entrada (H13) não tem endpoint: o job `Inbox` lê o IMAP e chama o mesmo `TicketsService` usado pela web.

## 5. Dependências principais

Versões estáveis consultadas no npm em 2026-12-10; ficam fixadas no `package-lock.json`. Todas gratuitas/open source.

| Pacote | Versão | Motivo |
|---|---|---|
| Node.js | 26 LTS (26.15.x, `.nvmrc`) | runtime; LTS ativa mais recente (a máquina de dev tem 24.22, precisa atualizar) |
| TypeScript | 6.0.x | tipagem; a 7.x ainda não é suportada pelo typescript-eslint (peer `<6.1`) |
| @nestjs/core, common, platform-express | 12.x | framework da API (ADR-001) |
| @nestjs/swagger | 12.x | OpenAPI gerado do código |
| @nestjs/schedule | 12.x | jobs agendados (ADR-015) |
| @nestjs/throttler | 6.x | rate limiting |
| prisma, @prisma/client | 7.10.x | ORM e migrações (a tag `latest` do CLI aponta para 8.0 RC: evitado) |
| nestjs-pino, pino | 5.x, 10.x | logs JSON com redação |
| helmet, cookie-parser | 9.x, atual | cabeçalhos de segurança, cookies |
| zod | 4.x | validação do `.env` e dos DTOs (com nestjs-zod) e formulários no web |
| @node-rs/argon2 | 2.x | hash Argon2id (binário pronto, sem compilar no Windows) |
| otplib, qrcode | 13.x | TOTP e QR code do MFA |
| nodemailer | 10.x | envio SMTP |
| imapflow, mailparser | 2.x, 3.x | leitura IMAP e parsing das respostas |
| marked + sanitize-html | atuais | Markdown da KB com sanitização (XSS) |
| next, react, react-dom | 16.x, 19.x | frontend (constituição) |
| tailwindcss | 4.x | estilos com tokens |
| radix-ui + shadcn/ui (código copiado) | atuais | componentes acessíveis |
| lucide-react | 1.x | ícones |
| @tanstack/react-query | 5.x | cache e estados de carregamento/erro |
| react-hook-form | 7.x | formulários |
| vitest, @vitest/coverage-v8 | 5.x | testes e cobertura |
| unplugin-swc, @swc/core | 2.x, 1.x | decorators do Nest no Vitest |
| supertest | 7.x | testes HTTP |
| @testing-library/react | atual | testes de componentes críticos |
| eslint, typescript-eslint, prettier | 10.x, 8.x, 3.x | lint e formatação |
| Imagens Docker | postgres:18-alpine, node:26-alpine, caddy:2-alpine, axllent/mailpit | banco, runtime, proxy, e-mail de dev |

Trocas em relação aos ADRs: **zod no lugar de class-validator** na API, para ter um só validador nos dois apps (ADR-032). Versões "atuais" são confirmadas no `npm install` da Fundação e o lockfile é commitado.

## 6. Estratégia de testes

| Nível | O que cobre | Ferramenta | Onde |
|---|---|---|---|
| Unitário (API) | services: regras de chamado (fluxo, reabertura em 7 dias, tempo de resolução), automação (idempotência), saldo de licenças, transições de GMUD, política de senha, TOTP, crypto, guards de permissão (matriz completa) | Vitest + SWC, relógio falso | `apps/api/src/**/*.spec.ts` |
| Integração (API) | endpoints reais com PostgreSQL real: login/MFA/convite/reset, **isolamento por cliente e por requisitante em todas as rotas de leitura e escrita**, RBAC por perfil, concorrência (versão do chamado, saldo da licença), job IMAP com `Inbox` falso, retenção de auditoria, migrações aplicadas do zero | Vitest + Supertest + `db-test` | `apps/api/test/integration/*.int.spec.ts` |
| Componentes (web) | formulários críticos (login, MFA, abrir chamado), guarda de rotas por perfil, formatação pt-BR | Vitest + Testing Library (jsdom) | `apps/web/src/**/*.test.tsx` |
| Estático | lint, formatação, tipos, dependências vulneráveis (`npm audit --audit-level=high`) | ESLint, Prettier, tsc | todo o repo |

- **Cobertura:** ≥ 80% (linhas e branches), medida em `apps/api/src/modules/**/*.service.ts`, `common/**` e `apps/web/src/lib/**` e `features/**` com lógica ("partes críticas", spec 10). `run test` falha abaixo disso.
- **Ordem do `run test`:** lint → formatação (check) → tipos → audit → sobe `db-test` → migrações → unitários + integração com cobertura → derruba `db-test`. Qualquer falha = código de saída ≠ 0.
- Cada critério de aceite das histórias vira pelo menos um teste (unitário ou de integração), com o ID da história no nome (`H12: reabre até 7 dias`).

## 7. Riscos e mitigação

| Risco | Impacto | Mitigação |
|---|---|---|
| Escopo grande para ~4 semanas | atraso | fases por valor: Fundação → Acesso → Chamados → Clientes/Inventário → Alertas → GMUD → KB → Configurações/API; cada fase demonstrável; KB e GMUD são as primeiras a ceder |
| Docker só no WSL | CLI/testes falham no Windows | `run.ps1` detecta e usa `wsl docker`; portas do WSL acessíveis em localhost; `run setup` verifica e explica o que fazer |
| Vazamento entre clientes | segurança/LGPD | filtro de escopo obrigatório no repository + testes de integração de isolamento para cada rota; 404 fora do escopo |
| Respostas por e-mail (IMAP) | chamados duplicados, e-mail ignorado | dedupe por `Message-ID`, remetente precisa ser o requisitante, remoção do texto citado; adapter falso nos testes; sem IMAP, recurso fica desligado |
| Jobs rodando em duplicidade | cobranças duplicadas | advisory lock + marcação de etapa (`automationStage`, `EXPIRY_NOTICE`) |
| Saldo de licença em concorrência | saldo negativo | transação com `SELECT ... FOR UPDATE` |
| Versões muito novas (Node 26, Nest 12, Next 16, Prisma 7, TS 6) | incompatibilidades | versões fixadas no lockfile; evitar RCs; TS 6 por compatibilidade do lint |
| Fim de linha CRLF no Windows | scripts `.sh` quebrados no contêiner | `.gitattributes` com LF (exceto `.ps1`/`.cmd`) |
| Perda da `ENCRYPTION_KEY` | MFA e senhas SMTP/IMAP inutilizáveis | documentar no README; guardar fora do servidor; sem backup do banco (decisão do responsável), avisar no README |
| Telas do Stitch usam CDN (Tailwind, Material Symbols, Google Fonts) | dependência externa e CSP | reimplementar com Tailwind local, lucide e fontes via pacotes `@fontsource-variable/*` (servidas localmente; o build não depende do Google Fonts) |
