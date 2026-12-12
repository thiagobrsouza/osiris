# Osiris

Sistema web para controle de chamados, inventário de ativos e licenças, GMUDs e base de conhecimento, voltado a equipes de NOC que atendem vários clientes.

Funcionalidades: chamados (portal do requisitante, fila do analista, e-mail de ida e volta, automação por inatividade e tempo de resolução), clientes e requisitantes, inventário de ativos e licenças com alertas de vencimento, GMUD com aprovação, base de conhecimento, auditoria de 7 dias, relatórios com planilha (XLSX), importação de clientes e requisitantes, MFA, LGPD (anonimização) e API com tokens.

> Especificação em `.ohana/specs/`, decisões em `.ohana/decisoes.md`, plano técnico em `.ohana/plano.md` e andamento em `.ohana/tarefas.md`.

## Pré-requisitos

- **Node.js 26 LTS** (veja `.nvmrc`)
- **Docker Engine** com Docker Compose v2 ou superior. No Windows, pode ser o Docker dentro do WSL: a CLI detecta e usa `wsl docker` automaticamente (veja [Docker no WSL](#docker-no-wsl)).

## Começando

```powershell
.\run.ps1 setup    # Windows (ou: run setup)
.\run.ps1 dev
```

```bash
./run.sh setup     # Linux/macOS/Git Bash
./run.sh dev
```

Depois do `dev`:

| O quê | Endereço |
|---|---|
| Aplicação web | http://localhost:3000 |
| API (OpenAPI, só em desenvolvimento) | http://localhost:3001/api/docs |
| Saúde da API | http://localhost:3001/health e `/health/ready` |
| E-mails enviados (Mailpit) | http://localhost:8025 |

### Usuários de exemplo

O `run setup` cria dados fictícios (só fora de produção). Todos usam a mesma senha, gerada no `.env` em `SEED_USER_PASSWORD`.

| E-mail | Perfil | Clientes |
|---|---|---|
| admin@osiris.test | Administrador | todos |
| gerente@osiris.test | Gerente | todos |
| mariana@osiris.test | Analista | todos |
| rafael@osiris.test | Analista | Clínica Vida Plena |
| beatriz@vidaplena.test | Requisitante | Clínica Vida Plena |
| carlos@horizonte.test | Requisitante | Construtora Horizonte |
| daniela@aurora.test | Requisitante (convite pendente) | Escola Aurora |
| fernanda@vidaplena.test | Requisitante | Clínica Vida Plena |
| joao@horizonte.test | Requisitante | Construtora Horizonte |
| luiza@aurora.test | Requisitante | Escola Aurora |

Para a demonstração, o sistema já vem com catálogo, 13 ativos e 5 licenças (algumas vencendo ou vencidas, para os alertas), 12 chamados em todos os status, 4 GMUDs (planejada, aguardando aprovação, aprovada e executada) , 5 artigos na base de conhecimento e 2 plantões (esta noite e o próximo fim de semana). Cada bloco só é criado se a área ainda estiver vazia: rodar `run setup` de novo não duplica nem altera o que você cadastrou.

## Comandos da CLI (`run`)

`run.sh` (Linux/macOS/Git Bash) e `run.ps1` (Windows) têm o mesmo comportamento; `run.cmd` é um atalho para o `run.ps1`. Sem argumentos, a CLI mostra a ajuda. Qualquer falha encerra com código de saída diferente de zero.

| Comando | O que faz |
|---|---|
| `setup` | Verifica Node e Docker, cria o `.env` (com segredos gerados), instala dependências (`npm ci`), sobe banco e Mailpit, aplica migrações e dados de exemplo. |
| `dev` | Sobe banco e Mailpit no Docker, aplica migrações e roda API e web com recarga automática. |
| `start` | Constrói as imagens e sobe tudo em contêineres, como em produção (local). |
| `test` | Roda **todas** as verificações: lint, formatação, tipos, `npm audit`, testes unitários e de integração (PostgreSQL real no contêiner `db-test`) e cobertura mínima de 80%. |
| `lint` | Linter, checagem de formatação e checagem de tipos. |
| `build` | Build da API e do web e imagens Docker. |
| `admin:create <nome> <e-mail>` | Cria um administrador **Pendente** e envia o convite por e-mail (ele define a própria senha; a senha nunca passa por argumento). Rodar de novo para um admin ainda pendente reenvia o convite. |
| `import <clientes\|requisitantes> <arquivo>` | Importa de `.csv` (separador `;` ou `,`, UTF-8 ou o padrão do Excel) ou `.xlsx` (primeira aba), até 1000 linhas. Cadastra as linhas válidas e lista as recusadas com o motivo (sai com erro se houver alguma). Requisitantes recebem o convite. Colunas: clientes = `nome`, `cnpj`, `logradouro`, `notas`; requisitantes = `cnpj do cliente`, `nome`, `e-mail`, `telefone`. Também pela tela Clientes › Importar. |
| `help` | Lista os comandos. |

## Estrutura

```
apps/api      API NestJS (controller → service → repository), Prisma, testes
apps/web      Next.js (App Router), tokens de design, textos em src/messages/pt-BR.ts
assets/brand  Logo (provisório)
docker/       Configuração do Caddy (produção)
docs/design   Telas de referência e design system
scripts/      Utilitários da CLI
```

Detalhes no [plano técnico](.ohana/plano.md).

## Variáveis de ambiente

Todas estão documentadas em [`.env.example`](.env.example). O `run setup` cria o `.env` e gera `ENCRYPTION_KEY`, `SESSION_SECRET` e `SEED_USER_PASSWORD`; se o `.env` já existe, só acrescenta as variáveis novas. O `.env` nunca vai para o git.

| Variável | Uso |
|---|---|
| `NODE_ENV`, `TZ`, `LOG_LEVEL` | Ambiente (`development`/`production`), fuso (padrão `America/Sao_Paulo`) e nível dos logs |
| `APP_URL` | URL pública (links nos e-mails) |
| `API_PORT`, `WEB_PORT`, `API_INTERNAL_URL` | Portas locais e destino do `/api` no servidor do Next |
| `POSTGRES_*`, `DATABASE_URL` | Banco de desenvolvimento |
| `TEST_DATABASE_URL` | Banco descartável dos testes |
| `ENCRYPTION_KEY` | Chave AES-256 (base64) para segredos TOTP e senhas SMTP/IMAP. **Guarde uma cópia fora do servidor: perdê-la invalida esses dados.** |
| `SESSION_SECRET` | Assinatura dos tokens CSRF |
| `RATE_LIMIT_PER_MINUTE`, `AUTH_RATE_LIMIT_PER_MINUTE` | Limite de requisições por IP por minuto (geral e nas rotas de login/recuperação) |
| `SEED_USER_PASSWORD` | Senha dos usuários de exemplo (só desenvolvimento) |
| `MAIL_TRANSPORT` | `smtp` envia de verdade; `memory` só nos testes automatizados |
| `SMTP_*` | Envio de e-mails (em dev, Mailpit). Pode ser substituído na tela Configurações › Definições de alerta (senha guardada criptografada) |
| `IMAP_*` | Caixa dedicada às respostas dos chamados, lida a cada 1 min: e-mails com `[INC-n]` no assunto vindos do requisitante entram no histórico (vazio = recebimento desativado; o envio continua). Também configurável na tela Definições de alerta |
| `DOMAIN`, `ACME_EMAIL` | Produção: domínio e e-mail do Let's Encrypt |

A API não sobe se faltar ou estiver inválida alguma variável obrigatória, e mostra a lista do que corrigir.

## Testes

```powershell
.\run.ps1 test
```

Os testes de integração usam o contêiner `db-test` (PostgreSQL em memória, porta 5433), que o `run test` sobe e remove. Para rodar à mão:

```bash
docker compose --profile test up -d --wait db-test
npm run test:coverage -w @osiris/api
```

## Docker no WSL

Sem Docker no Windows, a CLI usa o Docker do WSL. Como o WSL desliga quando fica ocioso (derrubando os contêineres), a CLI mantém uma sessão do WSL aberta enquanto `dev` e `test` rodam. Para usar `start` (contêineres em segundo plano) sem que eles parem, desative o desligamento por ociosidade no arquivo `%UserProfile%\.wslconfig`:

```ini
[wsl2]
vmIdleTimeout=-1
```

Depois rode `wsl --shutdown` uma vez para aplicar. Se os contêineres ainda pararem, mantenha um terminal do WSL aberto enquanto usa a aplicação.

## API e integrações

- Documentação OpenAPI: `/api/docs` (interface) e `/api/docs/openapi.json` (documento). Em desenvolvimento é aberta; em produção só abre para um **administrador** logado.
- Sistemas externos usam **tokens de API** criados em Configurações › Tokens de API (escopos `read` e `tickets:write`, clientes permitidos e expiração opcional). O token aparece uma única vez; envie no cabeçalho:

```bash
curl -H "Authorization: Bearer osr_..." https://SEU_DOMINIO/api/v1/tickets
```

  Cada rota informa na documentação se aceita token (`x-token-scope`). O uso fica registrado na auditoria.

## Produção

No servidor (com Docker), copie o repositório, crie o `.env` com valores próprios (incluindo `DOMAIN` e `ACME_EMAIL`) e rode:

```bash
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

O Caddy emite o certificado HTTPS (Let's Encrypt) e direciona `/api` para a API e o resto para o web. As migrações são aplicadas na subida da API.

Primeiro acesso: crie o administrador (o convite usa o SMTP do `.env` até você configurar o e-mail na tela **Definições de alerta**):

```bash
docker compose -f docker-compose.prod.yml exec api node dist/cli/admin-create.js "Maria Silva" maria@empresa.com.br
```

## Licença

Uso interno.
