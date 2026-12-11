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
- Configurações em `settings` por chave: `mail.smtp`, `mail.imap` (senha em `secret_enc`) e `alerts` (prazos e destinatários). Avisos de vencimento enviados ficam em `expiry_notices` (único por item, marco e data de vencimento) (ADR-035).
- Ativo ganha patrimônio `AST-<n>`, serial, status (Em operação, Manutenção); GMUD ganha código `GMUD-<n>`, risco e aprovação opcional do requisitante (ADR-030, ADR-031).
- Cliente e usuário podem ser arquivados (ADR-027).
- Novas entidades: status e regras de chamado, artigo da KB, GMUD, sessão, token de API, convite/código de recuperação, configuração, auditoria (ADR-006/008/011/030).

## Modelo de dados (erDiagram)

Cópia do `.ohana/plano.md` (seção 3), que traz também as convenções. Toda mudança de esquema atualiza os dois.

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
