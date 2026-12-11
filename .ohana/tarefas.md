# Tarefas: Osiris

> Mantido pelo agente. Legenda: `[ ]` pendente · `[~]` em andamento · `[x]` concluída · `[!]` bloqueada (com motivo)
> Formato: **ID** descrição · histórias · dependências · critério de pronto.

## Andamento do PROMPT-INICIAL

- [x] Fase 0: leitura e diagnóstico (ADR-001 a ADR-025)
- [x] Fase 1: especificação refinada; aprovada em 2026-12-10 (ajustes ADR-026 a ADR-031)
- [x] Fase 2: plano técnico (`.ohana/plano.md`); aprovado em 2026-12-10 (ADR-032)
- [x] Fase 3: tarefas (este arquivo)
- [~] Fase 4: execução
- [ ] Fase 5: entrega

## Fase 1: Fundação (esqueleto que anda)

- [x] **T001** Base do repositório: `.gitignore`, `.gitattributes`, `.nvmrc` (26), `.env.example`, `README.md` inicial, `CHANGELOG.md` (0.1.0) · — · — · arquivos existem; `git status` limpo após commit. ✔ Base criada: .gitignore, .gitattributes, .nvmrc 26, .env.example, README e CHANGELOG.
- [x] **T002** Monorepo npm workspaces (`apps/api`, `apps/web`), TypeScript 6, ESLint + Prettier na raiz · — · T001 · `npm run lint` e `npm run format:check` passam. ✔ Workspaces, TypeScript 6.0, ESLint 10 + Prettier; dependências instaladas; scripts de instalação revisados (allowScripts).
- [x] **T003** API NestJS: config validada com zod (falha sem variável), logs pino JSON com redação, helmet, `/health` e `/health/ready`, OpenAPI em `/api/docs` (dev) · — · T002 · API sobe e responde `/health`; teste unitário da config. ✔ Config zod (falha clara), pino JSON com redação, helmet, /health, OpenAPI em /api/docs, erro único problem+json; 15 testes. Overrides de effect e minimatch zeram o npm audit.
- [x] **T004** Prisma 7 + PostgreSQL: schema inicial (`Setting`), primeira migração, seed idempotente, `GET /api/v1/hello` lendo do banco · — · T003 · migração aplica do zero; teste de integração no `db-test` lê o valor do seed. ✔ Prisma 7 (adapter pg), migração `init`, seed idempotente, `/api/v1/hello` e `/health/ready`; testes de integração no db-test com `migrate deploy` (o Prisma bloqueia `migrate reset` por agente de IA).
- [x] **T005** Web Next.js: página inicial que chama `/api/v1/hello` (rewrite `/api` em dev) e mostra o dado do banco; tokens base em `tokens.css`; textos em `messages/pt-BR.ts`; logo placeholder em `assets/brand/logo.svg` · — · T004 · tela → API → banco funcionando; teste de componente. ✔ Next 16 com rewrite /api, tokens iniciais, mensagens pt-BR, logo provisório; página mostra o dado do banco (verificado com API e web rodando); 4 testes.
- [x] **T006** Vitest + cobertura (≥ 80%, falha abaixo) nos dois apps; `npm audit --audit-level=high` · — · T003–T005 · `npm test` roda unitários + integração e falha se a cobertura cair. ✔ Vitest 5 com projetos unit e integration na API, jsdom no web; limite de 80% verificado (falha com 0%); `npm audit` zerado.
- [x] **T007** Docker: Dockerfiles multi-stage não-root com healthcheck (api, web); `docker-compose.yml` (db, db-test, mailpit, api, web); `docker-compose.prod.yml` (db, api, web, caddy) + `Caddyfile` · — · T005 · `docker compose up` sobe tudo e o olá mundo funciona nos contêineres. ✔ Imagens multi-stage (usuário node, healthcheck); compose dev com perfis `test` e `app`; prod com Caddy. Verificado: api+web+db em contêineres, olá mundo OK, OpenAPI oculto em produção.
- [x] **T008** CLI `run.sh`, `run.ps1`, `run.cmd`: setup, start, dev, test, lint, build, help (Windows usa `wsl docker` quando necessário) · — · T006, T007 · todos os comandos rodam no PowerShell; `help` padrão; código de saída ≠ 0 em falha; README documenta. ✔ run.sh, run.ps1 (UTF-8 BOM, PowerShell 5.1) e run.cmd; detecção de Docker nativo ou WSL com sessão mantida; verificados no PowerShell: help, setup do zero, dev, test (25 testes, cobertura > 90%), lint (código 1 com erro), comando inválido (código 2); run.sh test no Git Bash.

## Fase 2: Design system e shell

- [x] **T009** Tokens completos (marca + superfícies claro/escuro do design system), fontes locais (Red Hat Text, Instrument Sans, Source Code Pro), alternador de tema · — · T008 · contraste AA validado nos pares texto/fundo. ✔ tokens.css claro/escuro (marca + superfícies), fontes @fontsource locais, tema com script anti-piscar; 42 pares de contraste AA testados nos dois temas.
- [x] **T010** Componentes base: botões (primário, secundário, fantasma, perigo), campo, seleção, caixa de marcação, tabela (vazio/carregando), card, modal de confirmação, toast, selo de status, paginação, cabeçalho de página · — · T009 · todos visíveis em `/_design` (só dev); testes dos que têm lógica. ✔ botões, campos, seleção, caixa, card, selos, tabela (carregando/vazio/erro), paginação, cabeçalho, modal (Radix, com texto de confirmação) e toast; catálogo em /_design (404 em produção).
- [x] **T011** Shell: barra lateral recolhível (240/72 px, gaveta < 768 px), cabeçalho com usuário, abas de Configurações, layout do portal; estados carregando/vazio/erro padrão · — · T010 · navegação conforme `docs/design`; responsivo. ✔ AppShell (240/72 px, gaveta < 768 px, preferência salva, trilha, contadores), abas de Configurações por perfil, PortalShell; prévias em /_design/shell e /_design/portal; ligação às rotas reais junto com o login (T020).

## Fase 3: Acesso e contas

- [x] **T012** Modelo `User`, `Session`, `UserToken`, `MfaRecoveryCode`, `AuditLog`, `Setting(security)`; seed com admin, gerente, analistas e requisitantes de exemplo · H01, H05 · T008 · migração + seed. ✔ migração access_accounts (Client, User, UserClient, Session, UserToken, MfaRecoveryCode, AuditLog); seed idempotente com 3 clientes e 7 usuários (senha de SEED_USER_PASSWORD, nunca em produção); Argon2id, AES-256-GCM, CNPJ e configuração de segurança padrão.
- [x] **T013** Login/logout com sessão em banco, cookie httpOnly, CSRF, Argon2id, bloqueio após 5 falhas, rate limit, expiração por inatividade · H01 · T012 · testes de integração dos critérios de H01. ✔ SessionGuard global (nega por padrão, @Public), cookies osiris_session (httpOnly) e osiris_csrf (HMAC), bloqueio por falhas seguidas, inatividade configurável + limite absoluto de 7 dias, rate limit geral e em /auth, auditoria mínima; 17 testes de integração.
- [x] **T014** Guard de permissões (matriz RBAC) e escopo de cliente reutilizável · H05 (matriz) · T013 · testes unitários da matriz completa. ✔ PERMISSIONS (20 ações) + @RequirePermission/PermissionGuard global (403); ClientScope (all/clients/requester) com clientWhere e assertInScope (404); /auth/me devolve as permissões; matriz testada nas 80 combinações.
- [x] **T015** Mailer (SMTP / memória / Mailpit) + modelos de e-mail pt-BR · H02, H03 · T012 · e-mail aparece no Mailpit em dev; teste com adapter em memória. ✔ Mailer abstrato com SmtpMailer (nodemailer) e MemoryMailer (MAIL_TRANSPORT=memory nos testes); modelos pt-BR de convite e código de recuperação com HTML escapado; envio conferido no Mailpit.
- [x] **T016** Convite e ativação de conta; reenviar convite · H03 · T014, T015 · testes de H03. ✔ InviteService (link 72 h, só hash no banco, reenvio invalida o anterior), POST /auth/invite/check e /accept (política de senha configurável, já entra), POST /users/:id/invite com permissão e escopo; 10 testes de integração. "E-mail já cadastrado" fica na criação (T021/T023).
- [x] **T017** Recuperação de senha por código · H02 · T015 · testes de H02. ✔ POST /auth/password/forgot (202 sempre) e /reset; código de 6 dígitos guardado como HMAC, 15 min, uso único, 5 erros invalidam; revoga sessões e desbloqueia a conta; ADR-006 alinhado à H02; 10 testes de integração.
- [x] **T018** MFA TOTP: configurar, verificar no login, códigos de recuperação, desativar, MFA obrigatório, reset pelo admin · H04 · T013 · testes de H04. ✔ /me/mfa/setup|enable|disable, /auth/mfa/verify, /users/:id/mfa/reset; segredo AES-GCM, anti-reuso do código (mfaLastTimeStep), 10 códigos de recuperação (HMAC, uso único), 5 erros revogam a tentativa; MFA obrigatório bloqueia o resto até configurar e não pode ser desativado pelo usuário; incluídos PATCH /me e POST /me/password (perfil, T020); 13 testes de integração.
- [x] **T019** Auditoria: registro das ações + job de retenção 7 dias · H19 · T013 · testes de H19 (registro e limpeza). ✔ GET /audit (só admin; filtros por usuário, ação, entidade, período; paginação), job diário 03:00 com trava de transação (pg_try_advisory_xact_lock) apagando > 7 dias; registros sem senha nem e-mail; 5 testes de integração.
- [x] **T020** Telas: login (+ etapa MFA), recuperar senha, ativar conta, meu perfil (dados, senha, MFA) · H01–H04 · T011, T016–T018 · conforme `docs/design`; testes dos formulários. ✔ Telas login (+ etapa MFA e código de recuperação), recuperar senha (código + nova senha), ativar conta e meu perfil (dados, senha, MFA com QR e códigos); portão de sessão escolhe o shell pelo perfil, logout; cliente da API com CSRF; 39 testes novos; verificado no navegador.
- [x] **T021** Gestão de usuários internos (API + tela Configurações › Usuários): perfis, clientes visíveis, arquivar, último admin protegido · H05 · T014, T016, T020 · testes de H05. ✔ API /users (lista com totais e filtros, criar com convite, editar perfil/status/clientes/MFA obrigatório; e-mail repetido 409; último admin 422; arquivar/mudar acesso revoga sessões; client-options); tela Configurações › Usuários com modal, reenviar convite e redefinir MFA; 9 testes de integração + 8 de tela.

## Fase 4: Clientes e requisitantes

- [x] **T022** Clientes: API (CNPJ validado, informações adicionais, arquivar, exclusão bloqueada em uso) + isolamento por analista · H06 · T014 · testes de H06 e de isolamento. ✔ /clients (lista com busca nome/CNPJ, paginação, aba arquivados; criar/editar com CNPJ validado e normalizado, 409 repetido; informações adicionais chave/valor; arquivar/desarquivar; excluir só gerente/admin, levando os requisitantes); escopo por cliente com 404; quem cadastra passa a ver o cliente; `clientUsage()` recebe as contagens de chamados/ativos/licenças nas T026/T037/T038 (bloqueio 422); 7 testes de integração.
- [x] **T023** Requisitantes: API (cadastro, convite opcional, reenviar, inativar) · H07 · T016, T022 · testes de H07. ✔ /clients/:id/requesters (lista com status e busca, cadastro Pendente com convite opcional), /requesters/:id (editar, inativar/reativar com revogação de sessões, excluir só gerente/admin); reenvio via /users/:id/invite; 409 e-mail repetido; anonimizado não editável; escopo 404; `requesterUsage()` recebe a contagem de chamados na T027; 8 testes de integração.
- [x] **T024** Tela de clientes e requisitantes · H06, H07 · T011, T022, T023 · conforme `docs/design/clientes_os_ris`. ✔ Tela Clientes (carteira com abas Ativos/Arquivados e contagem, busca nome/CNPJ, detalhe com informações adicionais, cadastrar/editar com máscara de CNPJ, arquivar/desarquivar, excluir só gerente/admin) e Requisitantes (abas Ativos/Inativos; adicionar com convite, editar, reenviar, inativar/reativar, excluir); "arquivar requisitante" do design = inativar (H07); 8 testes de tela; verificado no navegador.
- [x] **T025** Anonimização LGPD (API + ação na tela) · H08 · T023 · testes de H08. ✔ POST /users/:id/anonymize (só admin): nome vira "Titular anonimizado #id", e-mail/telefone/senha/MFA apagados, sessões, convites e códigos removidos, status Anonimizado; requisitante em qualquer status, interno só inativo/arquivado; não anonimiza a si mesmo; irreversível (422 na segunda vez); auditoria sem os dados; ação com digitação "ANONIMIZAR" nas telas de requisitantes e usuários; 3 testes de integração + 3 de tela.

## Fase 5: Chamados

- [x] **T026** Modelo `TicketStatus`, `Ticket`, `TicketEvent` + sequência `INC-`; status padrão no seed · H09 · T022 · migração. ✔ Tabelas ticket_statuses, tickets (INC-n por sequência, versão, período em aberto e soma do tempo de resolução) e ticket_events (resposta, nota, mudança; canal; dedupe IMAP); 6 status padrão do ADR-029 e configuração ticketFlow (reabertura 7 d) no seed; 2 chamados de exemplo; cliente/requisitante com chamados não podem ser excluídos.
- [x] **T027** API de chamados do requisitante: abrir, listar só os próprios, detalhe sem notas internas, responder, fechar, reabrir em 7 dias · H09–H12 · T026 · testes de H09–H12 e isolamento entre requisitantes. ✔ /v1/portal/tickets (só requisitante): abrir (Baixa/Média/Alta), listar só os próprios com filtro por situação, busca por assunto/protocolo e totais; detalhe só com respostas públicas; responder (Aguardando retorno/Resolvido → Em atendimento); fechar (congela o tempo); reabrir com motivo em até 7 dias (configurável), senão 422; 404 para chamados de outros; 4 testes.
- [x] **T028** API de chamados do analista: fila filtrada por clientes, abrir em nome de requisitante, editar com controle de versão, atribuir, resposta/nota, excluir, ativo vinculado · H14, H15 · T026 · testes de H14–H15. ✔ /v1/tickets (internos): fila no escopo de clientes com filtros (status, situação, prioridade, cliente, analista, meus, sem responsável), busca, ordenação e totais; abrir em nome do requisitante (Crítica permitida); PATCH com versão (409 em conflito) e histórico de → para; responsável só entre analistas com acesso ao cliente; resposta pública/nota interna; excluir auditado; opções de analistas e status; ativo vinculado fica para a Fase 7 (sem tabela de ativos); 5 testes.
- [x] **T029** Tempo de resolução (soma de períodos com reaberturas) · H16 · T027 · testes de H16. ✔ Tempo corrido: período em aberto + soma dos períodos encerrados; Resolvido/Fechado param o relógio, reabertura inicia novo período; lista e detalhe trazem resolution {seconds, running}; formato "2 d 4 h 15 min"; 5 testes unitários + 1 de integração.
- [x] **T030** Notificações por e-mail do chamado (abertura, resposta, atribuição, status) com `[INC-n]` · H13, H15 · T015, T027 · testes com Mailer em memória. ✔ TicketNotifier com assunto "[INC-n] ...": confirmação de abertura (inclusive pelo analista), resposta pública e mudança de status ao requisitante; atribuição, resposta, fechamento e reabertura ao responsável; quem agiu não recebe; nota interna não envia; falha de envio não desfaz a ação; 2 testes com Mailer em memória.
- [x] **T031** Telas: fila e detalhe do analista, novo chamado · H14–H16 · T011, T028 · conforme `chamados_analistas_os_ris`. ✔ Tela /tickets: totais (na fila, em atendimento, aguardando cliente), busca, filtros de status/prioridade/responsável, ordenação, tabela com protocolo, cliente/requisitante, prioridade, status, responsável e tempo; modal "Abrir chamado" com cliente → requisitante → responsável; /tickets/[id]: descrição, tempo, histórico com notas e de → para, resposta/nota, edição com versão (aviso de conflito) e exclusão por permissão; "SLA em risco" do design fica de fora (não há SLA na spec); 6 testes.
- [x] **T032** Portal do requisitante: meus chamados, abrir, detalhe, responder, fechar, reabrir · H09–H12 · T011, T027 · conforme `meus_chamados_requisitante_os_ris`. ✔ Portal /portal: totais (ativos, aguardando sua resposta, resolvidos), busca, filtro por situação ("Aguardando você"), tabela com analista; modal "Abrir novo chamado" com urgência Baixa/Média/Alta; /portal/tickets/[id]: conversa (próprias mensagens como "Você", canal e-mail indicado), responder, fechar com confirmação, reabrir com motivo dentro do prazo ou orientar novo chamado; 5 testes; verificado no navegador com e-mails [INC-n] no Mailpit.

## Fase 6: Fluxo automático e e-mail de entrada

- [x] **T033** Configuração do fluxo (3 etapas, status, aviso) API + tela Definições de tickets · H18 · T026 · testes de H18. ✔ GET/PUT /v1/settings/ticket-flow (admin/gerente): 3 etapas com dias (inteiros ≥ 1, encerramento > cobrança) e status por etapa, aviso ao encerrar, prazo de reabertura; CRUD de status (Aberto fixo, em uso só desativa, no fluxo ou último da etapa não sai); auditado; tela /settings/tickets com etapas, resumo ao vivo e lista de status; ADR-034; 4 testes de API + 3 unitários + 4 de tela.
- [x] **T034** Job de automação (15 min, advisory lock, idempotente, cobranças) · H17 · T030, T033 · testes de H17 com relógio falso. ✔ TicketAutomationService a cada 15 min com advisory lock: Aberto → 1ª transição, Em atendimento → Aguardando retorno com cobrança (evento e e-mail), Aguardando → Encerrado sem resposta com a nota e aviso opcional; dias desde a última interação; uma etapa por rodada, automationStage + versão garantem idempotência; requisitante vê cobranças e avisos; jobs parados nos testes; 3 testes com relógio falso.
- [x] **T035** Inbox IMAP (adapter real/falso), job de 1 min, vínculo por `[INC-n]`, remetente, dedupe, reabertura por e-mail · H13 · T030 · testes de H13. ✔ Mailbox (IMAP real com imapflow/mailparser, memória nos testes, desativada sem IMAP_HOST); job a cada 1 min com advisory lock; vínculo por [INC-n] no assunto, só do e-mail do requisitante, texto citado removido, dedupe por Message-ID; resposta entra como pela web (canal e-mail); fechado reabre dentro do prazo, fora dele e-mail orientando novo chamado; ignorados só no log técnico (sem endereço/conteúdo); aviso "Recebimento desativado" na tela fica com a T039; 3 testes + 2 unitários.

## Fase 7: Inventário e alertas

- [x] **T036** Catálogo: tipos, fabricantes, modelos (API + tela) · H22 · T014 · testes de H22. ✔ Migração do inventário (tipos, fabricantes, modelos, ativos, licenças, ativo↔licença, chamado→ativo); /v1/catalog/{types,manufacturers,models}: internos cadastram, gerente/admin excluem; nomes únicos sem diferenciar maiúsculas (modelo por fabricante); em uso bloqueia com a lista (usedBy, ativos fora do escopo só contam); auditado; tela /assets/catalog com abas; 3 testes de API + 3 de tela.
- [x] **T037** Ativos: API (`AST-n`, status, garantia, arquivar, responsável) + tela · H23 · T036, T022 · testes de H23 e isolamento. ✔ /v1/assets: patrimônio AST-0001, cliente, modelo, responsável (requisitante do cliente), serial, status, entrada, garantia ≥ entrada, notas; situação (vigente, vence em 30 dias, vencido, arquivado) com totais; filtros por status, cliente, modelo, fabricante, tipo e busca; arquivar/desarquivar; excluir só gerente/admin; isolamento 404; chamado ganha ativo vinculado do mesmo cliente (histórico; sai ao trocar o cliente); telas /assets e /assets/[id]; "Vincular licenças" fica com a T038; 4 testes de API + 3 unitários + 3 de tela.
- [x] **T038** Licenças: API (saldo com bloqueio em transação, associação em lote) + tela · H24 · T037 · testes de H24, incluindo concorrência. ✔ /v1/licenses: software, chave, quantidade ≥ 1, modelo, cliente, entrada/expiração; disponíveis/total e situação (Disponível, A vencer, Esgotada, Vencida, Arquivada); topo com assentos, disponíveis e vencendo em 30 dias; POST /licenses/assign em lote, tudo ou nada, com FOR UPDATE (sem saldo, outro cliente ou arquivado: nada grava); desassociar devolve; quantidade não cai abaixo do uso; telas /licenses (seleção + "Associar a ativos"), "Vincular licenças" na lista e no detalhe do ativo, desassociar; 4 testes de API (com concorrência) + 4 de tela.
- [x] **T039** Definições de alerta (SMTP/IMAP na tela, testar conexão, prazos, destinatários) · H20, H25 · T015 · testes de H20 (e-mail). ✔ Tela /settings/email (admin/gerente): SMTP (host, porta, STARTTLS/SSL/nenhuma, remetente, nome, senha) e IMAP que sobrepõem o .env quando ativos; senhas AES-256-GCM em settings.secret_enc, nunca devolvidas (em branco mantém); "Testar conexão" com a mensagem do servidor sem a senha; envio e leitura passam a usar a configuração vigente; aviso "Recebimento desativado"; prazos 30/7 para licenças e garantias (reforço < primeiro aviso) e destinatários (gerentes, analistas, admins, e-mails extras); auditado; 4 testes de API + 1 unitário + 3 de tela.
- [x] **T040** Job de vencimentos (marcos 1º aviso e reforço, sem duplicar) · H25 · T038, T039 · testes de H25. ✔ Job diário 07:00 (Brasília, com trava): licenças e garantias não arquivadas na janela do primeiro aviso; marco FIRST/FINAL (quem entra já na janela do reforço recebe só o reforço); tabela expiry_notices única por item+marco+data (renovação recomeça); um e-mail por destinatário com a lista ordenada por prazo; gerentes/analistas só dos seus clientes, admins e e-mails extras conforme a tela; item sem destinatário fica pendente; 4 testes H25.
- [~] **T041** Dashboard (chamados por status, licenças a vencer, próximas GMUDs, recentes) · H14, H25 · T028, T038 · conforme `dashboard_inicial_os_ris`.

## Fase 8: GMUD

- [ ] **T042** GMUD: modelo, `GMUD-n`, transições, aprovação do requisitante (portal/link), chamados relacionados, histórico · H27 · T028 · testes de H27.
- [ ] **T043** Telas de GMUD e aprovação no portal · H27 · T042 · conforme `gmuds_os_ris`.

## Fase 9: Base de conhecimento

- [ ] **T044** KB: API com busca full-text em português, Markdown sanitizado + telas · H26 · T014 · testes de H26 (busca e sanitização).

## Fase 10: Segurança, integrações e auditoria

- [ ] **T045** Configurações de segurança (política de senha, sessão, bloqueio) API + tela · H20 · T013 · testes de H20 (segurança).
- [ ] **T046** Tokens de API (criar, escopos, clientes, expiração, revogar) + tela · H21 · T014 · testes de H21.
- [ ] **T047** Tela de auditoria (filtros) · H19 · T019 · teste de acesso só admin.
- [ ] **T055** Comando `run admin:create <nome> <e-mail>`: cria admin Pendente e envia o convite (primeiro acesso em produção) · H03, H05 · T021 · teste do script e README (ADR-033).
- [ ] **T048** OpenAPI completo e revisado; em produção só para admin autenticado · H21 · T046 · documento gerado sem rotas faltando.

## Fase 11: Entrega (PROMPT-INICIAL, Fase 5)

- [ ] **T049** Dados de exemplo completos para demonstração · — · todas · `run setup` + `run dev` mostram o sistema populado.
- [ ] **T050** Verificação final: todos os comandos da CLI, Docker do zero, README completo, critérios de aceite marcados em `02-funcionalidades.md`, relatório final · todas · T049 · relatório entregue.

## Fase 12: Desejáveis (só após a Fase 11)

- [ ] **T051** Importação CSV/XLSX de clientes e requisitantes (tela + `run import`) · H31 · T050.
- [ ] **T052** Relatórios de chamados + "Gerar planilha" · H30 · T050.
- [ ] **T053** Painel de plantão · H29 · T050.
- [ ] **T054** Integração Zabbix · H28 · T050.

## Bloqueios e pendências do responsável

1. SLA aparece nas telas, mas não está na spec: fica de fora até decisão (ADR-027).
2. Perfis "Analista N1/N2" e "Gestor de Mudanças" das telas: seguem os 4 perfis da spec até decisão (ADR-027).

## Notas da Fase 1 (Fundação)

- Docker no WSL: o WSL desliga quando ocioso; a CLI mantém uma sessão aberta durante `dev` e `test`. Para `start`, ver README ("Docker no WSL").
- npm 11: scripts de instalação liberados só para prisma, @prisma/engines, @swc/core e esbuild (`allowScripts`); telemetria @scarf/scarf negada.
- Overrides em `package.json`: `effect` ^3.22.6 e `minimatch` ^11.0.12 (vulnerabilidades em dependências do Prisma e do Nest CLI).
