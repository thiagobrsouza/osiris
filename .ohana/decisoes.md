# Registro de decisões (ADR): Osiris

> Cada decisão relevante ganha uma entrada. Nunca apague entradas antigas: marque como "Substituída por ADR-XXX".

## Modelo

### ADR-000: Título curto da decisão
- **Data:** aaaa-mm-dd
- **Status:** Proposta | Aceita | Substituída por ADR-XXX
- **Contexto:** o problema e as restrições.
- **Decisão:** o que foi escolhido.
- **Alternativas consideradas:** e por que não.
- **Consequências:** o que muda, riscos, custos.

---

> ADR-001 a ADR-025: Fase 0 (2026-12-10), especificação aprovada pelo responsável em 2026-12-10. ADR-026 em diante: ajustes após a aprovação.

### ADR-001: Framework do backend: NestJS
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** spec 05 deixa "Express puro ou NestJS". Exigências: camadas controller/service/repository, RBAC, OpenAPI sempre atualizado, jobs agendados, testes.
- **Decisão:** NestJS (versão estável mais recente) com adaptador Express.
- **Alternativas consideradas:** Express puro: mais leve, mas exigiria montar à mão injeção de dependência, guards de permissão, validação e geração de OpenAPI.
- **Consequências:** guards nativos para RBAC e isolamento por cliente; `@nestjs/swagger` gera o OpenAPI a partir do código; `@nestjs/schedule` para jobs. Curva de aprendizado um pouco maior.

### ADR-002: Organização do repositório: monorepo com npm workspaces
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** frontend e backend separados (constituição); spec 05 deixa a organização ao agente; npm já instalado (pnpm não).
- **Decisão:** um repositório com `apps/api` (NestJS) e `apps/web` (Next.js), npm workspaces, lockfile único, Node fixado em `.nvmrc` e `engines` (LTS mais recente, confirmada na Fase 2).
- **Alternativas consideradas:** dois repositórios (mais atrito para CLI única e versionamento); Turborepo/Nx (abstração desnecessária para 2 apps).
- **Consequências:** `run` orquestra os dois apps; sem pacote compartilhado até haver necessidade real.

### ADR-003: "Empresa" do multi-tenant = Cliente
- **Data:** 2026-12-10
- **Status:** Aceita (responsável, 2026-12-10)
- **Contexto:** spec 07 pede "dados separados por empresa"; spec 01 fala em "múltiplas empresas com múltiplos usuários"; spec 02 diz que o analista "pode estar associado a um ou todos os clientes". O cenário é um NOC que atende vários clientes.
- **Decisão:** uma única organização operadora (o NOC). Cada **Cliente** é a unidade de isolamento: requisitantes, ativos, licenças, chamados e GMUDs pertencem a um cliente. Toda consulta filtra pelo escopo do usuário (requisitante: só os próprios chamados; analista: só clientes associados ou "todos"; gerente/admin: todos). Testes de integração provam o isolamento.
- **Alternativas consideradas:** SaaS multi-organização (vários NOCs no mesmo sistema): não aparece em nenhum fluxo e multiplica a complexidade.
- **Consequências:** coluna `clientId` + filtro obrigatório na camada repository; catálogo (tipos, fabricantes, modelos) e base de conhecimento são globais.

### ADR-004: Usuários e requisitantes na mesma tabela
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** spec 06 lista "Requisitante" e "Usuários" separados, mas todo requisitante recebe convite e faz login.
- **Decisão:** tabela única `User` com `role` (ADMIN, MANAGER, ANALYST, REQUESTER); requisitante tem `clientId` e `phone`. Status: INVITED, ACTIVE, INACTIVE, ANONYMIZED.
- **Alternativas consideradas:** duas tabelas com login duplicado: dobra a lógica de autenticação.
- **Consequências:** autenticação, convite, MFA e auditoria únicos.

### ADR-005: Interpretação das permissões (RBAC)
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** "Gerente não gerencia parte de usuários", mas o fluxo diz que o analista cadastra requisitantes.
- **Decisão:** "usuários" = usuários internos (admin/gerente/analista), geridos só pelo admin. Requisitantes são geridos por analista, gerente e admin. Exclusão: analista exclui só chamados e GMUDs; gerente exclui todo o resto, exceto usuários internos; admin tudo. Logs de auditoria e configurações de segurança: só admin. Matriz completa em `02-funcionalidades.md`.
- **Alternativas consideradas:** nenhuma coerente com o fluxo descrito.
- **Consequências:** guard de permissão por ação (`ticket:delete`, `user:manage`...), testado.

### ADR-006: Autenticação: sessão em banco + cookie httpOnly; senha Argon2id
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** login por e-mail e senha, 2FA, rate limiting, poucos usuários simultâneos.
- **Decisão:** sessão opaca guardada no PostgreSQL (hash do token), cookie `httpOnly; Secure; SameSite=Lax`, expiração por inatividade configurável (padrão 8 h); proteção CSRF por token de duplo envio; senhas com Argon2id; bloqueio temporário após 5 tentativas falhas (configurável); rate limiting global e reforçado em `/auth/*`. Inclui "Esqueci minha senha" por e-mail com código de 6 dígitos, uso único, válido por 15 min e invalidado após 5 erros (conforme H02; ajuste registrado na T017), indispensável para um produto em produção.
- **Alternativas consideradas:** JWT com refresh token: revogação mais difícil, sem ganho para 15 usuários.
- **Consequências:** logout e revogação imediatos; frontend e API no mesmo domínio (ver ADR-013).

### ADR-007: 2FA por TOTP, opcional para usuários internos
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** "Usuários do sistema podem ou não usar MFA, isso para os analistas."
- **Decisão:** TOTP (RFC 6238, apps como Google Authenticator/Authy), opcional, disponível para admin, gerente e analista; 10 códigos de recuperação de uso único; admin pode redefinir o MFA de um usuário. Segredo TOTP criptografado no banco. Requisitantes não usam MFA.
- **Alternativas consideradas:** MFA por e-mail (mais fraco); WebAuthn (mais complexo, fica para depois).
- **Consequências:** biblioteca TOTP gratuita; nenhuma dependência de serviço pago.

### ADR-008: Acesso de integrações: tokens de API
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** spec 02 pede definir a melhor forma de acesso à API (token, usuário leitura...). Integrações futuras: Zabbix, 3CX/PABX.
- **Decisão:** admin cria **tokens de API** nomeados, com escopos (`read`, `tickets:write`), opcionalmente restritos a clientes e com data de expiração. O token é mostrado uma única vez e guardado como hash. Uso: cabeçalho `Authorization: Bearer <token>`. Toda ação registrada na auditoria.
- **Alternativas consideradas:** "usuário leitura" com senha (credencial humana em máquina, sem escopo); OAuth2 client credentials (excesso para o volume).
- **Consequências:** rotação simples (criar novo, revogar antigo); mesma API REST documentada em OpenAPI.

### ADR-009: Fluxo de chamados configurável
- **Data:** 2026-12-10
- **Status:** Substituída por ADR-029 (fluxo das telas)
- **Contexto:** "fluxos alterados nas configurações conforme o administrador"; "status mudam conforme passam os dias sem atuação"; "fecham automaticamente em 7 dias sem interação"; requisitante "fecha e reabre em até 7 dias".
- **Decisão:**
  - Status configuráveis (nome, cor, ordem), cada um ligado a uma categoria fixa: `OPEN`, `IN_PROGRESS`, `WAITING_REQUESTER`, `RESOLVED`, `CLOSED`. Padrão: Novo, Em atendimento, Aguardando requisitante, Resolvido, Fechado.
  - Regras de automação configuráveis: "chamado no status X sem interação há N dias → mudar para Y e/ou enviar cobrança". Padrão: cobrança ao requisitante após 2 e 5 dias em "Aguardando requisitante"; fechamento automático após 7 dias sem interação (qualquer status não fechado, exceto `IN_PROGRESS` com interação do analista); "Novo" sem atuação do analista por 1 dia → alerta por e-mail ao gerente.
  - Reabertura: o requisitante pode reabrir até 7 dias (configurável) após o fechamento.
  - Tempo total de resolução = da abertura até o primeiro `RESOLVED`/`CLOSED` (tempo corrido, sem horário comercial); reabertura soma o novo período.
  - Job agendado a cada 15 min dentro da API.
- **Alternativas consideradas:** motor de workflow genérico (complexo demais); status fixos (contraria a regra de negócio).
- **Consequências:** admin e gerente configuram (é "parte do sistema", não segurança).

### ADR-010: Respostas por e-mail: SMTP para envio, IMAP para entrada
- **Data:** 2026-12-10
- **Status:** Aceita (responsável confirmou a caixa IMAP, 2026-12-10)
- **Contexto:** requisitante "responde os chamados por e-mail"; spec 07 só cita SMTP próprio (SMTP só envia).
- **Decisão:** envio por SMTP; recebimento lendo uma caixa dedicada (ex.: chamados@empresa) por IMAP a cada 1 min. O e-mail é ligado ao chamado pelo identificador no assunto (`[OS-123]`) e só é aceito se o remetente for o requisitante do chamado; o texto citado é removido. Ambos atrás de adapters (diretriz da spec 07), com implementação falsa em dev/testes. Em dev, Mailpit captura os e-mails enviados.
- **Alternativas consideradas:** webhook de provedor de e-mail (serviço pago/externo).
- **Consequências:** precisa de credenciais IMAP no `.env` de produção; sem elas, a resposta por e-mail fica desativada e o resto funciona.

### ADR-011: Auditoria com retenção de 7 dias
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** "Manter logs de atividades por 7 dias apenas"; gerente não vê logs.
- **Decisão:** tabela `AuditLog` (quem, quando, ação, entidade, id, IP, resumo das mudanças, sem senhas/tokens/dados pessoais desnecessários). Job diário apaga registros com mais de 7 dias. Tela de consulta só para admin. O histórico do chamado (respostas e mudanças) é parte do chamado e não expira.
- **Alternativas consideradas:** logs só em arquivo (difícil de consultar pela interface).
- **Consequências:** os logs técnicos (JSON, stdout) seguem a rotação do Docker.

### ADR-012: Stack do frontend: Next.js + Tailwind + shadcn/ui + lucide
- **Data:** 2026-12-10
- **Status:** Aceita, com ajuste do ADR-028 (tipografia e tema das telas)
- **Contexto:** spec 03 deixa biblioteca, ícones, tipografia, navegação, tema e dispositivos em aberto; WCAG 2.2 AA; tokens centralizados.
- **Decisão:** Next.js (App Router), Tailwind CSS com tokens em variáveis CSS, componentes shadcn/ui (Radix, acessíveis, código no projeto, gratuitos), ícones lucide-react, fonte Inter servida localmente via `next/font`. Formulários com react-hook-form + zod; dados com TanStack Query. Textos em arquivo central de mensagens pt-BR.
- **Alternativas consideradas:** MUI (visual menos alinhado à marca, mais pesado); Mantine (bom, mas tematização dos tokens menos direta).
- **Consequências:** catálogo `/_design` só em dev; tema claro.

### ADR-013: Rede e implantação: proxy reverso Caddy
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** servidor próprio com Docker; certificados por Let's Encrypt, Cloudflare em avaliação; cookie de sessão exige mesmo domínio.
- **Decisão:** em produção, Caddy na frente: `/` → web, `/api` → api; HTTPS automático com Let's Encrypt; compatível com Cloudflare em modo proxy (Full strict) se adotado depois. Em dev, o Next reescreve `/api` para a API.
- **Alternativas consideradas:** Nginx + certbot (mais configuração manual); Traefik (mais complexo).
- **Consequências:** um único domínio; CSP e HSTS aplicados no Caddy/Next e Helmet na API.

### ADR-014: Ferramentas de teste e qualidade
- **Data:** 2026-12-10
- **Status:** Aceita, com ajuste do ADR-026 (banco de teste via compose)
- **Contexto:** spec 10 deixa ferramentas em aberto; unitários + integração com banco real em container; cobertura ≥ 80% com falha abaixo disso.
- **Decisão:** Vitest nos dois apps (com SWC na API para decorators do Nest); Supertest para testes HTTP; Testcontainers (PostgreSQL real) para integração; Testing Library no web; ESLint + Prettier; `tsc --noEmit`; `npm audit --audit-level=high` em `run test`. Cobertura medida nas camadas críticas (services, guards, auth, regras de chamado, isolamento) com limite de 80%.
- **Alternativas consideradas:** Jest (padrão do Nest, mais lento e com uma ferramenta diferente por app).
- **Consequências:** `run test` exige Docker rodando (ver pergunta 2).

### ADR-015: Jobs agendados dentro da API
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** "fila: não precisa agora"; jobs: automação de chamados, leitura IMAP, vencimentos, limpeza de auditoria.
- **Decisão:** `@nestjs/schedule` dentro da API, com trava no PostgreSQL (advisory lock) para não rodar duas vezes se houver mais de uma instância.
- **Alternativas consideradas:** worker separado ou fila (Redis/BullMQ): desnecessário para o volume.
- **Consequências:** um contêiner a menos.

### ADR-016: Criptografia de dados sensíveis e gestão de segredos
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** spec 09 pede criptografia no banco e deixa a gestão de segredos ao agente.
- **Decisão:** segredos só em `.env` (fora do git), lidos e validados na inicialização (a API não sobe se faltar variável); `.env.example` com todas as variáveis sem valores reais; em produção, `.env` no servidor com permissão restrita (600). Criptografia AES-256-GCM em nível de aplicação para segredos TOTP e senhas de SMTP/IMAP salvas em configuração; tokens de sessão, convite, reset e API guardados só como hash. Dados pessoais (nome, e-mail, telefone) ficam em claro para permitir busca, protegidos por acesso e anonimização.
- **Alternativas consideradas:** cofre de segredos (Vault): infraestrutura extra sem necessidade agora.
- **Consequências:** perder a chave `ENCRYPTION_KEY` invalida MFA e senhas de integração salvas; documentar no README.

### ADR-017: LGPD: anonimização do titular
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** spec 09 pede excluir/anonimizar dados do titular.
- **Decisão:** admin anonimiza um requisitante (ou usuário interno inativo): nome vira "Titular anonimizado #id", e-mail e telefone são removidos, sessões e tokens revogados, status `ANONYMIZED`. Chamados permanecem para histórico, sem os dados pessoais do titular no cabeçalho. Ação irreversível, com confirmação, e registrada na auditoria.
- **Alternativas consideradas:** exclusão física (quebraria o histórico de chamados).
- **Consequências:** e-mails antigos já enviados não são alcançados (fora do sistema).

### ADR-018: Inventário: ativos, licenças e vencimentos
- **Data:** 2026-12-10
- **Status:** Aceita, com ajuste do ADR-031 (alertas e campos das telas)
- **Contexto:** spec 06 e fluxo: fabricante → modelos → ativos/licenças; ativo pode ter licenças (reduz quantidade); controlar entrada, vencimento e arquivamento; notificar vencimentos por e-mail; associar ativos a usuários.
- **Decisão:**
  - Licença ganha `clientId` (isolamento, ADR-003) e quantidade disponível = quantidade − ativos associados; associar além do total é bloqueado.
  - Ativo pode ter um requisitante responsável (opcional) e várias licenças.
  - Arquivamento: ativo/licença ganha `archivedAt`; arquivados saem das listas padrão e dos alertas.
  - Vencimentos: job diário envia e-mail com os itens que vencem em 30, 7 e 1 dia (configurável) para os analistas associados ao cliente e para gerentes.
- **Alternativas consideradas:** quantidade manual (perde o controle automático pedido).
- **Consequências:** sem preços nem contratos (fora de escopo).

### ADR-019: Informações opcionais dos clientes
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** objetivo "ter informações opcionais dos clientes, porém importantes"; spec 06 lista nome, CNPJ, logradouro e notas.
- **Decisão:** além dos campos listados (CNPJ validado), o cliente tem uma lista de "informações adicionais" chave/valor livre (ex.: "Horário de atendimento", "Contato de emergência") e notas.
- **Alternativas consideradas:** criar vários campos fixos (inventaria requisitos).
- **Consequências:** flexível sem mudar o esquema.

### ADR-020: Base de conhecimento e GMUD
- **Data:** 2026-12-10
- **Status:** Substituída por ADR-030 (escopo aceito como essencial)
- **Contexto:** objetivos citam KB e GMUD, mas a spec 06 não define seus dados.
- **Decisão:**
  - KB: artigo com título, conteúdo em Markdown (renderizado com sanitização), categoria, tags, autor, datas; busca por texto (PostgreSQL full-text em português); uso interno (analista, gerente, admin).
  - GMUD: título, cliente, descrição, janela planejada (início/fim), impacto (baixo/médio/alto), plano de execução, plano de retorno, responsável, status (Rascunho, Agendada, Em execução, Concluída, Cancelada) e chamados relacionados; e-mail opcional aos requisitantes do cliente quando agendada.
- **Alternativas consideradas:** KB visível a requisitantes (não pedido); fluxo de aprovação de GMUD (não pedido).
- **Consequências:** ajustes futuros sem mudar a arquitetura.

### ADR-021: Observabilidade e formatos
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** spec 08: logs JSON, `/health`, p95 ≤ 500 ms, America/Sao_Paulo, dd/mm/aaaa.
- **Decisão:** pino (JSON) com redação de senhas, tokens, cookies e e-mails; id de correlação por requisição; `/health` (vivo) e `/health/ready` (banco). Datas guardadas em UTC e exibidas em America/Sao_Paulo, formato dd/mm/aaaa HH:mm.
- **Alternativas consideradas:** stack de métricas (Prometheus/Grafana): não pedida.
- **Consequências:** logs consultados via `docker compose logs`.

### ADR-022: Importação CSV/XLSX
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** aparece como "desejável" (spec 02) e como comando extra da CLI (spec 15).
- **Decisão:** entra na fase de desejáveis, após todas as essenciais. A CLI ganha `run import <clientes|requisitantes> <arquivo>` nessa fase, reaproveitando o mesmo serviço da API, com validação linha a linha e relatório de erros. Requisitantes importados recebem convite.
- **Alternativas consideradas:** fazer na Fundação (antecipa um desejável, contraria a spec 02).
- **Consequências:** na Fundação a CLI tem os 7 comandos padrão; `import` é adicionado depois.

### ADR-023: Git: branch `main` e envio ao remoto
- **Data:** 2026-12-10
- **Status:** Aceita (push na main ao fim de cada fase, 2026-12-10)
- **Contexto:** o repositório foi criado com branch `master`; a spec 12 pede `main`, commits direto na principal, mas push "só nas branches de funcionalidade" (que não existem nesse fluxo).
- **Decisão:** renomear a branch para `main`; commits locais ao fim de cada tarefa; **não** fazer push até o responsável confirmar.
- **Alternativas consideradas:** criar branches de funcionalidade só para poder fazer push (contraria o fluxo solo).
- **Consequências:** nada sai da máquina sem autorização.

### ADR-024: Design sem telas prontas
- **Data:** 2026-12-10
- **Status:** Substituída por ADR-027 (telas encontradas)
- **Contexto:** spec 03 diz que há telas em `docs/design/`, mas a pasta não existe no projeto. `prompts/telas.md` indica: desktop e celular (responsivo), estilo minimalista e limpo, tema claro.
- **Decisão:** seguir o estilo de `prompts/telas.md`: interface minimalista, limpa e densa o suficiente para NOC; navegação por **barra lateral** recolhível para usuários internos e **portal simplificado** (barra superior) para requisitantes; responsiva (desktop primeiro, celular usável); referências: Linear (clareza, atalhos), Zendesk/Freshdesk (fluxo de atendimento). Se as telas forem enviadas depois, elas passam a valer.
- **Alternativas consideradas:** parar até as telas chegarem (bloquearia sem necessidade).
- **Consequências:** o catálogo `/_design` permite validar a identidade cedo.

### ADR-025: Logo: placeholder e o que evitar
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação da especificação, 2026-12-10)
- **Contexto:** logo ainda não existe; spec 04 deixa "o que evitar" em aberto.
- **Decisão:** placeholder SVG simples (olho estilizado minimalista + "Osiris") em `assets/brand/logo.svg`. Evitar: dourado/ornamentos "egípcios" literais, hieróglifos, gradientes, sombras, mais de duas cores, traços finos que somem em 32 px.
- **Alternativas consideradas:** nenhuma.
- **Consequências:** o arquivo final só substitui o placeholder.

### ADR-026: Docker pelo WSL e banco de teste via compose
- **Data:** 2026-12-10
- **Status:** Aceita
- **Contexto:** a máquina de desenvolvimento tem Docker Engine 29 e Compose v5 dentro do WSL (Ubuntu), sem Docker no Windows. Testcontainers rodando no Node do Windows precisaria do daemon exposto por TCP.
- **Decisão:** `run.ps1` usa `docker` se existir no PATH do Windows; senão, usa `wsl docker` automaticamente. Os testes de integração usam um serviço `db-test` do docker compose (PostgreSQL em tmpfs, porta local 5433), que `run test` sobe e derruba. As portas do WSL ficam acessíveis em `localhost` no Windows. No Linux, o mesmo fluxo roda direto.
- **Alternativas consideradas:** Testcontainers (exige expor o daemon sem TLS); instalar Docker Desktop (pago para empresas grandes).
- **Consequências:** substitui Testcontainers no ADR-014; nenhum daemon exposto em rede; continua sendo PostgreSQL real em contêiner.

### ADR-027: As telas de `docs/design/` são a referência visual
- **Data:** 2026-12-10
- **Status:** Aceita
- **Contexto:** o responsável enviou 14 telas (Stitch, HTML) e o design system `os_ris_design_system.md`, antes em `ohana/docs/design/` (pasta do kit, fora do git). Movidas para `docs/design/`.
- **Decisão:** seguir as telas em layout, componentes, textos e navegação: barra lateral (Dashboard, Chamados, Ativos, Licenças, GMUDs, Clientes, Configurações) recolhível (240/72 px, gaveta no celular); Configurações com abas (Usuários, Definições de alerta, Definições de tickets, Relatórios, Meu perfil). Identificadores: chamado `INC-<n>`, ativo `AST-<n>`, GMUD `GMUD-<n>`. Recuperação de senha por **código enviado por e-mail** (6 dígitos, 15 min, uso único), como na tela. Telas que não existem no design (base de conhecimento, auditoria, tokens de API, segurança) seguem o mesmo padrão; "Base de conhecimento" entra na barra lateral e Segurança, Tokens de API e Auditoria como abas de Configurações (só admin). Divergências com a spec, onde a spec vence:
  - Perfis: a tela mostra "Analista N1/N2" e "Gestor de Mudanças"; ficam os 4 perfis da spec (pergunta ao responsável no resumo).
  - Senha: a tela diz "pelo menos 8 caracteres"; padrão 12, configurável pelo admin (mínimo 8).
  - SLA e "aguardando aprovação do comitê" aparecem nas telas, mas não estão na spec: ficam de fora até decisão (pergunta ao responsável).
  - Relatórios aparecem nas telas, mas são desejáveis (H30): a aba só entra na fase de desejáveis.
- **Alternativas consideradas:** manter o design proposto no ADR-024 (ignoraria o material do responsável).
- **Consequências:** o mapa de telas em `03-design.md` aponta o arquivo de referência de cada tela.

### ADR-028: Cores, tipografia e tema
- **Data:** 2026-12-10
- **Status:** Aceita
- **Contexto:** as telas usam primária #005C55 e fontes Red Hat Text, Instrument Sans e Source Code Pro, com modo claro e escuro. A spec 03 manda usar as cores da identidade (#0e4e41 e #49d0a7) no lugar das cores do modelo.
- **Decisão:** cores da marca da spec 04 (`color-primary` #0e4e41, `color-secondary` #49d0a7) e as superfícies e neutros do design system das telas. Tipografia das telas (Red Hat Text nos títulos, Instrument Sans no texto, Source Code Pro nos códigos), servida localmente pelos pacotes `@fontsource-variable/*` (o build não depende do Google Fonts; ajuste na T009), no lugar da Inter do ADR-012. Tema claro por padrão e escuro opcional (alternador no cabeçalho, respeitando a preferência do sistema), com tons validados para contraste AA.
- **Alternativas consideradas:** usar as cores do Stitch (contraria a spec 03).
- **Consequências:** os tokens do design system viram variáveis CSS; os ícones continuam lucide (as telas usam Material Symbols por CDN, o que traria dependência externa e outro estilo).

### ADR-029: Fluxo de chamados conforme a tela "Definições de tickets"
- **Data:** 2026-12-10
- **Status:** Aceita
- **Contexto:** substitui o ADR-009. A tela define um fluxo linear por inatividade: status inicial fixo "Aberto" → 1ª transição após N dias → status de "sem retorno do requisitante" após N dias → "Encerrado sem resposta" após N dias, com aviso opcional ao requisitante. A spec pede fechamento automático em 7 dias sem interação.
- **Decisão:**
  - Status com categorias fixas (`OPEN`, `IN_PROGRESS`, `WAITING_REQUESTER`, `RESOLVED`, `CLOSED`) e nomes configuráveis; padrão: Aberto (fixo), Em atendimento, Aguardando retorno, Resolvido, Encerrado sem resposta, Fechado.
  - As 3 etapas automáticas da tela, com dias e status configuráveis por admin/gerente. O padrão respeita a spec: Aberto → Em atendimento (1 d) → Aguardando retorno (2 d sem interação) → Encerrado sem resposta (7 d sem interação do requisitante), com aviso ao requisitante ligado. Cobranças por e-mail ao requisitante a cada etapa sem retorno.
  - Qualquer interação reinicia a contagem. Reabertura pelo requisitante até 7 dias após o fechamento. Tempo de resolução como no ADR-009 (tempo corrido, somando reaberturas).
- **Alternativas consideradas:** regras genéricas do ADR-009 (mais flexíveis, sem tela de referência).
- **Consequências:** configuração mais simples; o job a cada 15 min aplica as etapas de forma idempotente.

### ADR-030: Escopo essencial ampliado; GMUD e KB conforme as telas
- **Data:** 2026-12-10
- **Status:** Aceita
- **Contexto:** substitui o ADR-020. O responsável aceitou como essenciais os objetivos da spec 01 (inventário, KB, GMUD, vencimentos, configurações, API). A tela de GMUD define risco, aprovação opcional do requisitante e status próprios.
- **Decisão:**
  - GMUD: código `GMUD-<n>`, título, cliente, analista responsável, data/hora de execução (início e fim), nível de risco (Baixo, Médio, Alto, Crítico), descrição técnica e plano de retorno, chamados relacionados. Aprovação do requisitante opcional: o analista escolhe um requisitante do cliente; ele recebe e-mail e aprova ou recusa pelo portal ou pelo link; o analista também pode "Registrar aprovação" manualmente. Status: Planejada → (Aguardando aprovação) → Aprovada → Executada, ou Cancelada.
  - KB: igual ao ADR-020 (Markdown sanitizado, categorias, tags, busca em português, uso interno), em tela nova no padrão do design.
- **Alternativas consideradas:** GMUD sem aprovação (ignoraria a tela).
- **Consequências:** o requisitante ganha no portal uma área de "aprovações pendentes" quando houver GMUD para ele.

### ADR-031: Alertas de vencimento e campos do inventário conforme as telas
- **Data:** 2026-12-10
- **Status:** Aceita
- **Contexto:** ajusta o ADR-018. A tela "Definições de alerta" separa licenças e garantia de ativos, cada uma com "primeiro aviso" e "reforço final", e destinatários configuráveis. As telas de ativos e licenças mostram patrimônio, hostname, serial, status e situação.
- **Decisão:**
  - Alertas: dois marcos por tipo (padrão: licenças 30 e 7 dias; garantia de ativos 30 e 7 dias), destinatários escolhidos na tela (padrão: gerentes e analistas associados ao cliente). SMTP configurado na mesma tela (sobrepõe o `.env`; senha criptografada; "Testar conexão").
  - Ativo: código `AST-<n>` (patrimônio), nome/hostname, modelo (categoria = tipo do modelo), cliente, serial (opcional), responsável (opcional), data de entrada, garantia (= data de expiração), status (Em operação, Manutenção) e arquivamento.
  - Licença: software/nome, chave ou serial, quantidade, disponíveis, entrada, expiração; situação calculada (Disponível, A vencer, Esgotada, Vencida); associação em lote a ativos (uma unidade por ativo).
  - Chamado pode ter um ativo vinculado (opcional, do mesmo cliente).
- **Alternativas consideradas:** marcos fixos 30/7/1 do ADR-018.
- **Consequências:** sem preço nem contrato (fora de escopo), mesmo com o texto "Contrato anual" aparecendo nas telas.

### ADR-032: Validação com zod na API e no web
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação do plano, 2026-12-10)
- **Contexto:** o plano usa zod para validar o `.env` e os formulários do web; o padrão do NestJS é class-validator.
- **Decisão:** zod (4.x) também nos DTOs da API, via `nestjs-zod` (gera o OpenAPI a partir dos esquemas).
- **Alternativas consideradas:** class-validator + class-transformer: dois validadores diferentes no projeto.
- **Consequências:** um só jeito de validar; esquemas podem ser compartilhados no futuro, se surgir necessidade.

### ADR-033: Ajustes da Fase 3 (acesso e contas) e primeiro administrador
- **Data:** 2026-12-10
- **Status:** Aceita (aprovação do responsável ao fim da Fase 3)
- **Contexto:** durante a Fase 3 surgiram pontos não detalhados nas specs.
- **Decisão:**
  - MFA obrigatório pelo admin não pode ser desativado pelo próprio usuário.
  - Perfil: `PATCH /me` (nome, telefone) e `POST /me/password` (senha atual + nova; encerra as outras sessões).
  - Tabela de clientes criada já na Fase 3; `GET /users/client-options` lista os clientes ativos para associar a usuários internos.
  - Senha dos usuários de exemplo vem de `SEED_USER_PASSWORD` (`.env`); o `setup` completa variáveis que faltarem sem alterar as existentes.
  - Usuário Pendente só vira Ativo ao aceitar o convite; o admin pode alternar entre Ativo, Inativo e Arquivado depois disso.
  - Primeiro administrador em produção: comando `run admin:create <nome> <e-mail>`, que cria o usuário Pendente e envia o convite (T055). A senha nunca passa por argumento nem por variável.
- **Alternativas consideradas:** admin inicial por variáveis de ambiente com senha (expõe a senha no ambiente).
- **Consequências:** produção depende do SMTP configurado para o primeiro acesso.


### ADR-034: Ajustes das Fases 4 e 5 e contagem do fluxo automático
- **Data:** 2026-12-11
- **Status:** Aceita (ajustes das Fases 4 e 5 aprovados pelo responsável); contagem do fluxo a confirmar no fim da Fase 6
- **Contexto:** pontos não detalhados nas specs durante clientes, requisitantes e chamados; a tela "Definições de tickets" soma os dias das etapas ("Total: 10 dias"), enquanto H17 fala em "7 dias sem interação" para encerrar.
- **Decisão:**
  - Fase 4: excluir cliente leva os requisitantes; quem cadastra o cliente fica associado; "arquivar requisitante" = inativar; anonimização de interno só depois de inativo/arquivado.
  - Fase 5: reabertura volta a "Aberto" com o motivo no histórico; resposta do requisitante a chamado Resolvido volta a "Em atendimento" e reinicia o relógio; ativo vinculado entra na Fase 7; sem "SLA em risco" (não há SLA na spec).
  - Fluxo automático: os dias de cada etapa contam desde a última interação no chamado (não se somam). Padrão 1, 2 e 7 dias, como em H17; o encerramento precisa de mais dias que a cobrança. O resumo mostra os dias de cada etapa, sem "Total".
  - Status de chamado: "Aberto" é o único inicial e só muda a cor; status com chamados só desativa; status usado no fluxo ou último ativo da etapa não sai.
- **Alternativas consideradas:** dias somados como na tela (o encerramento padrão iria para 10 dias, contra a spec).
- **Consequências:** o job (T034) compara cada etapa com a última interação; mudanças automáticas de status não reiniciam a contagem.


### ADR-035: Ajustes da Fase 7 (inventário, alertas e dashboard)
- **Data:** 2026-12-11
- **Status:** Aceita (aprovação do responsável ao fim da Fase 7)
- **Contexto:** pontos não detalhados nas specs durante catálogo, ativos, licenças, definições de alerta, job de vencimentos e dashboard.
- **Decisão:**
  - Patrimônio exibido com zeros à esquerda (`AST-0001`), como no design; o detalhe do ativo é página própria (não painel lateral).
  - Excluir item do catálogo em uso devolve 422 com a lista de quem usa (`usedBy`, até 10 + "e mais N"); itens fora do escopo do usuário só entram na contagem.
  - Ativo/licença com licenças vinculadas não troca de cliente; o responsável do ativo é requisitante do mesmo cliente; trocar o cliente do chamado desfaz o vínculo com o ativo.
  - Ativos e licenças arquivados não recebem vínculos; licenças ganham arquivar/desarquivar e as situações "Vencida" e "Arquivada".
  - Associação em lote é tudo-ou-nada (trava de linha); par já vinculado não consome instalação.
  - SMTP/IMAP da tela sobrepõem o `.env` só quando "ativos"; senhas em `settings.secret_enc` (AES-256-GCM), nunca devolvidas; senha em branco mantém a guardada.
  - Alertas: marcos registrados em `expiry_notices` (item + marco + data de vencimento; renovação recomeça). Quem entra direto na janela do reforço recebe só o reforço. Gerentes/analistas recebem só itens dos clientes associados; administradores e e-mails extras são opcionais. Item sem destinatário fica pendente. Job às 07:00 (Brasília).
  - Dashboard: chamados dos últimos 30 dias por status em barras (nome, quantidade e %), no lugar da rosca; card de GMUD vazio até a Fase 8.
  - Testes web: tempo limite de 15 s e espera de 3 s nos `findBy*` (fluxos longos com cobertura e API em paralelo).
- **Alternativas consideradas:** rosca no gráfico (cor seria a única identidade das fatias); um aviso por item e destinatário (muitos e-mails).
- **Consequências:** a Fase 8 alimenta o card de GMUD do dashboard.


### ADR-036: Ajustes da Fase 8 (GMUD)
- **Data:** 2026-12-11
- **Status:** Aceita (aprovação do responsável ao fim da Fase 8)
- **Contexto:** pontos não detalhados nas specs e no design durante a GMUD.
- **Decisão:**
  - Janela de execução com início e fim (H27 pede início < fim); detalhe em página própria.
  - Edição só em Planejada ou Aguardando aprovação; cliente e aprovador não mudam na edição (novo aprovador via "Solicitar aprovação").
  - Recusa mantém a exigência de aprovação (nova solicitação ou "Registrar aprovação").
  - Link de aprovação: token de uso único (só o hash no banco), válido até o fim da janela; perde a validade ao responder, cancelar ou executar. Aprovação pelo portal ou pelo link; respostas simultâneas não se sobrepõem.
  - O requisitante vê resumo e descrição, não os chamados relacionados nem o histórico interno.
  - Requisitante aprovador de GMUD não pode ser excluído (orientação: inativar).
- **Alternativas consideradas:** campo único "Data de execução" do design (sem fim da janela).
- **Consequências:** o dashboard mostra GMUDs da semana e as próximas.


### ADR-037: Ajustes da Fase 9 (base de conhecimento)
- **Data:** 2026-12-11
- **Status:** Aceita (aprovação do responsável ao fim da Fase 9)
- **Contexto:** detalhes da KB não definidos nas specs.
- **Decisão:**
  - Markdown exibido com `react-markdown` + `remark-gfm` (MIT): HTML bruto descartado, links só http(s)/mailto/âncoras, imagens viram texto `[descrição]` (sem upload na spec). A API guarda e devolve o Markdown original.
  - Busca: extensão `unaccent` + `tsvector` em português (título > categoria/tags > conteúdo) mantido por trigger, índice GIN; cada palavra vale como prefixo e todas são exigidas; ordem por relevância.
  - Categoria em texto livre com sugestões das existentes; tags em minúsculas, sem repetição, até 10.
- **Alternativas consideradas:** cadastro de categorias; sanitizar HTML no servidor (a spec pede exibição sanitizada).
- **Consequências:** novas migrações devem manter a função `osiris_unaccent` e o trigger `kb_articles_search_trigger`.


### ADR-038: Ajustes da Fase 10 (segurança, integrações e auditoria)
- **Data:** 2026-12-11
- **Status:** Aceita (aprovação do responsável ao fim da Fase 10)
- **Contexto:** detalhes de configurações de segurança, tokens de API, auditoria, `admin:create` e OpenAPI não definidos nas specs.
- **Decisão:**
  - Configurações de segurança só para admin, com limites: senha mínima 12–64, sessão ociosa 5–1440 min, tentativas 3–20, bloqueio 1–1440 min; valem na hora e a mudança é auditada.
  - Tokens de API: prefixo `osr_` (a lista mostra só o início), guardados como hash SHA-256, valor exibido uma única vez; expiração até o fim do dia escolhido (Brasília); revogação por `POST /v1/api-tokens/:id/revoke`; tela e gestão só para admin.
  - Só rotas marcadas aceitam token: `read` = consultas (GET) de chamados, clientes, ativos e licenças; `tickets:write` = abrir, editar e comentar chamados. Nunca excluir. O token age como analista restrito aos clientes do token; eventos criados por token ficam sem autor.
  - Uso de token na auditoria (H19): escritas sempre; leituras no máximo uma vez por minuto por token; caminho sem query string.
  - Filtros da auditoria mostram só valores presentes no log; período por dia inteiro no fuso do navegador; 50 por página.
  - `run admin:create` compila a API (`nest build`) e roda com node (mesmo caminho de produção via `docker compose exec`); reexecutar para admin pendente reenvia o convite; auditado como Sistema.
  - OpenAPI gerado dos controllers e schemas zod, em `/api/docs/openapi.json`; em produção 401 sem login e 403 para não-admin.
- **Alternativas consideradas:** auditar toda leitura por token (log inflado por monitoramento); executar `admin:create` com tsx (sem metadados de decorators, a injeção do Nest falha).
- **Consequências:** novas rotas que devam aceitar token precisam de `@TokenScope`; o teste do OpenAPI falha se alguma rota ficar sem documentação.


### ADR-039: Ajustes da Fase 11 (entrega)
- **Data:** 2026-12-11
- **Status:** Aceita (aprovação do responsável ao fim da Fase 11)
- **Contexto:** detalhes dos dados de demonstração e da verificação final não definidos nas specs.
- **Decisão:**
  - Dados de demonstração (`prisma/demo-data.ts`) só fora de produção; cada área (inventário, chamados, GMUDs, artigos) só é populada se estiver vazia, para o `setup` repetido não duplicar nem alterar o que foi cadastrado.
  - Três requisitantes extras (fernanda@vidaplena.test, joao@horizonte.test, luiza@aurora.test), com a mesma senha dos usuários de exemplo.
  - `setup`/`dev` sempre completam o `.env` existente com as variáveis novas do `.env.example` (sem alterar valores), como já dizia o README.
- **Alternativas consideradas:** recriar os dados de demonstração a cada `setup` (apagaria o que o usuário cadastrou).
- **Consequências:** o resultado de cada história essencial está marcado em `02-funcionalidades.md`; pendências do responsável continuam as do ADR-027 (SLA e perfis extras).


### ADR-040: Ajustes da Fase 12 (desejáveis)
- **Data:** 2026-12-12
- **Status:** Aceita (aprovação do responsável ao fim da Fase 12)
- **Contexto:** detalhes de importação, relatórios e plantão não definidos nas specs; Zabbix depende de critérios do responsável.
- **Decisão:**
  - Importação (H31): `.csv` (`;` ou `,`, UTF-8 ou Windows-1252) ou `.xlsx` (primeira aba), até 2 MB e 1000 linhas; cabeçalhos sem diferença de acento/maiúsculas. Linha a linha: válidas cadastradas, recusadas com linha e motivo (repetido no arquivo, já cadastrado, cliente arquivado ou fora do escopo, campo inválido). CNPJ numérico do Excel tem zeros à esquerda completados. `run import` roda como Sistema (sem restrição de clientes), aceita caminho relativo à pasta de chamada e sai com erro se houver linha recusada.
  - Bibliotecas (MIT): `read-excel-file` (leitura XLSX) e `fflate` (gerador XLSX próprio); `write-excel-file` recusado por vulnerabilidades.
  - Relatórios (H30): chamados abertos no período (até 366 dias, fuso de Brasília); concluídos = resolvidos/fechados entre eles; tempo médio = média do tempo de resolução dos concluídos; visão por período agrupa por dia até 62 dias, senão por mês; "Top 10 solicitações" = assuntos mais frequentes (sem diferença de maiúsculas/espaços). Acesso dos três perfis internos, no escopo de clientes; aba Relatórios em Configurações; planilha com Resumo, consolidação, Top 10 e lista de chamados. Sem SLA (ADR-027).
  - Plantão (H29): item "Plantão" no menu; janelas com início/fim livres (até 96 h), atalhos 19h–7h e sex 19h–seg 7h, sem bloqueio em horário comercial (feriados); qualquer usuário interno ativo pode ser escalado; gerente/admin editam, toda a equipe interna consulta "De plantão agora" (nome, telefone, e-mail) e a escala dos últimos 7 e próximos 30 dias; ações auditadas.
  - Zabbix (H28/T054): bloqueado até o responsável definir os critérios (canal de aviso, destinatários, vínculo host→cliente, autenticação do webhook, tratamento da recuperação).
- **Alternativas consideradas:** importação tudo-ou-nada (uma linha ruim travaria o arquivo inteiro); escala semanal recorrente no plantão (não cobre trocas e feriados).
- **Consequências:** novas rotas de upload ficam documentadas no OpenAPI como multipart; o gerador XLSX (`common/spreadsheet/xlsx.ts`) serve a futuras exportações.
