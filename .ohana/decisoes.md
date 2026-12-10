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

> Status "Proposta" = decidido pelo agente na Fase 0, aguardando aprovação da especificação pelo responsável.

### ADR-001: Framework do backend: NestJS
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** spec 05 deixa "Express puro ou NestJS". Exigências: camadas controller/service/repository, RBAC, OpenAPI sempre atualizado, jobs agendados, testes.
- **Decisão:** NestJS (versão estável mais recente) com adaptador Express.
- **Alternativas consideradas:** Express puro: mais leve, mas exigiria montar à mão injeção de dependência, guards de permissão, validação e geração de OpenAPI.
- **Consequências:** guards nativos para RBAC e isolamento por cliente; `@nestjs/swagger` gera o OpenAPI a partir do código; `@nestjs/schedule` para jobs. Curva de aprendizado um pouco maior.

### ADR-002: Organização do repositório: monorepo com npm workspaces
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** frontend e backend separados (constituição); spec 05 deixa a organização ao agente; npm já instalado (pnpm não).
- **Decisão:** um repositório com `apps/api` (NestJS) e `apps/web` (Next.js), npm workspaces, lockfile único, Node fixado em `.nvmrc` e `engines` (LTS mais recente, confirmada na Fase 2).
- **Alternativas consideradas:** dois repositórios (mais atrito para CLI única e versionamento); Turborepo/Nx (abstração desnecessária para 2 apps).
- **Consequências:** `run` orquestra os dois apps; sem pacote compartilhado até haver necessidade real.

### ADR-003: "Empresa" do multi-tenant = Cliente
- **Data:** 2026-12-10
- **Status:** Proposta (confirmar com o responsável: pergunta 1)
- **Contexto:** spec 07 pede "dados separados por empresa"; spec 01 fala em "múltiplas empresas com múltiplos usuários"; spec 02 diz que o analista "pode estar associado a um ou todos os clientes". O cenário é um NOC que atende vários clientes.
- **Decisão:** uma única organização operadora (o NOC). Cada **Cliente** é a unidade de isolamento: requisitantes, ativos, licenças, chamados e GMUDs pertencem a um cliente. Toda consulta filtra pelo escopo do usuário (requisitante: só os próprios chamados; analista: só clientes associados ou "todos"; gerente/admin: todos). Testes de integração provam o isolamento.
- **Alternativas consideradas:** SaaS multi-organização (vários NOCs no mesmo sistema): não aparece em nenhum fluxo e multiplica a complexidade.
- **Consequências:** coluna `clientId` + filtro obrigatório na camada repository; catálogo (tipos, fabricantes, modelos) e base de conhecimento são globais.

### ADR-004: Usuários e requisitantes na mesma tabela
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** spec 06 lista "Requisitante" e "Usuários" separados, mas todo requisitante recebe convite e faz login.
- **Decisão:** tabela única `User` com `role` (ADMIN, MANAGER, ANALYST, REQUESTER); requisitante tem `clientId` e `phone`. Status: INVITED, ACTIVE, INACTIVE, ANONYMIZED.
- **Alternativas consideradas:** duas tabelas com login duplicado: dobra a lógica de autenticação.
- **Consequências:** autenticação, convite, MFA e auditoria únicos.

### ADR-005: Interpretação das permissões (RBAC)
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** "Gerente não gerencia parte de usuários", mas o fluxo diz que o analista cadastra requisitantes.
- **Decisão:** "usuários" = usuários internos (admin/gerente/analista), geridos só pelo admin. Requisitantes são geridos por analista, gerente e admin. Exclusão: analista exclui só chamados e GMUDs; gerente exclui todo o resto, exceto usuários internos; admin tudo. Logs de auditoria e configurações de segurança: só admin. Matriz completa em `02-funcionalidades.md`.
- **Alternativas consideradas:** nenhuma coerente com o fluxo descrito.
- **Consequências:** guard de permissão por ação (`ticket:delete`, `user:manage`...), testado.

### ADR-006: Autenticação: sessão em banco + cookie httpOnly; senha Argon2id
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** login por e-mail e senha, 2FA, rate limiting, poucos usuários simultâneos.
- **Decisão:** sessão opaca guardada no PostgreSQL (hash do token), cookie `httpOnly; Secure; SameSite=Lax`, expiração por inatividade configurável (padrão 8 h); proteção CSRF por token de duplo envio; senhas com Argon2id; bloqueio temporário após 5 tentativas falhas (configurável); rate limiting global e reforçado em `/auth/*`. Inclui "Esqueci minha senha" por e-mail (link de uso único, 1 h), indispensável para um produto em produção.
- **Alternativas consideradas:** JWT com refresh token: revogação mais difícil, sem ganho para 15 usuários.
- **Consequências:** logout e revogação imediatos; frontend e API no mesmo domínio (ver ADR-013).

### ADR-007: 2FA por TOTP, opcional para usuários internos
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** "Usuários do sistema podem ou não usar MFA, isso para os analistas."
- **Decisão:** TOTP (RFC 6238, apps como Google Authenticator/Authy), opcional, disponível para admin, gerente e analista; 10 códigos de recuperação de uso único; admin pode redefinir o MFA de um usuário. Segredo TOTP criptografado no banco. Requisitantes não usam MFA.
- **Alternativas consideradas:** MFA por e-mail (mais fraco); WebAuthn (mais complexo, fica para depois).
- **Consequências:** biblioteca TOTP gratuita; nenhuma dependência de serviço pago.

### ADR-008: Acesso de integrações: tokens de API
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** spec 02 pede definir a melhor forma de acesso à API (token, usuário leitura...). Integrações futuras: Zabbix, 3CX/PABX.
- **Decisão:** admin cria **tokens de API** nomeados, com escopos (`read`, `tickets:write`), opcionalmente restritos a clientes e com data de expiração. O token é mostrado uma única vez e guardado como hash. Uso: cabeçalho `Authorization: Bearer <token>`. Toda ação registrada na auditoria.
- **Alternativas consideradas:** "usuário leitura" com senha (credencial humana em máquina, sem escopo); OAuth2 client credentials (excesso para o volume).
- **Consequências:** rotação simples (criar novo, revogar antigo); mesma API REST documentada em OpenAPI.

### ADR-009: Fluxo de chamados configurável
- **Data:** 2026-12-10
- **Status:** Proposta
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
- **Status:** Proposta (confirmar caixa IMAP: pergunta 4)
- **Contexto:** requisitante "responde os chamados por e-mail"; spec 07 só cita SMTP próprio (SMTP só envia).
- **Decisão:** envio por SMTP; recebimento lendo uma caixa dedicada (ex.: chamados@empresa) por IMAP a cada 1 min. O e-mail é ligado ao chamado pelo identificador no assunto (`[OS-123]`) e só é aceito se o remetente for o requisitante do chamado; o texto citado é removido. Ambos atrás de adapters (diretriz da spec 07), com implementação falsa em dev/testes. Em dev, Mailpit captura os e-mails enviados.
- **Alternativas consideradas:** webhook de provedor de e-mail (serviço pago/externo).
- **Consequências:** precisa de credenciais IMAP no `.env` de produção; sem elas, a resposta por e-mail fica desativada e o resto funciona.

### ADR-011: Auditoria com retenção de 7 dias
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** "Manter logs de atividades por 7 dias apenas"; gerente não vê logs.
- **Decisão:** tabela `AuditLog` (quem, quando, ação, entidade, id, IP, resumo das mudanças, sem senhas/tokens/dados pessoais desnecessários). Job diário apaga registros com mais de 7 dias. Tela de consulta só para admin. O histórico do chamado (respostas e mudanças) é parte do chamado e não expira.
- **Alternativas consideradas:** logs só em arquivo (difícil de consultar pela interface).
- **Consequências:** os logs técnicos (JSON, stdout) seguem a rotação do Docker.

### ADR-012: Stack do frontend: Next.js + Tailwind + shadcn/ui + lucide
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** spec 03 deixa biblioteca, ícones, tipografia, navegação, tema e dispositivos em aberto; WCAG 2.2 AA; tokens centralizados.
- **Decisão:** Next.js (App Router), Tailwind CSS com tokens em variáveis CSS, componentes shadcn/ui (Radix, acessíveis, código no projeto, gratuitos), ícones lucide-react, fonte Inter servida localmente via `next/font`. Formulários com react-hook-form + zod; dados com TanStack Query. Textos em arquivo central de mensagens pt-BR.
- **Alternativas consideradas:** MUI (visual menos alinhado à marca, mais pesado); Mantine (bom, mas tematização dos tokens menos direta).
- **Consequências:** catálogo `/_design` só em dev; tema claro.

### ADR-013: Rede e implantação: proxy reverso Caddy
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** servidor próprio com Docker; certificados por Let's Encrypt, Cloudflare em avaliação; cookie de sessão exige mesmo domínio.
- **Decisão:** em produção, Caddy na frente: `/` → web, `/api` → api; HTTPS automático com Let's Encrypt; compatível com Cloudflare em modo proxy (Full strict) se adotado depois. Em dev, o Next reescreve `/api` para a API.
- **Alternativas consideradas:** Nginx + certbot (mais configuração manual); Traefik (mais complexo).
- **Consequências:** um único domínio; CSP e HSTS aplicados no Caddy/Next e Helmet na API.

### ADR-014: Ferramentas de teste e qualidade
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** spec 10 deixa ferramentas em aberto; unitários + integração com banco real em container; cobertura ≥ 80% com falha abaixo disso.
- **Decisão:** Vitest nos dois apps (com SWC na API para decorators do Nest); Supertest para testes HTTP; Testcontainers (PostgreSQL real) para integração; Testing Library no web; ESLint + Prettier; `tsc --noEmit`; `npm audit --audit-level=high` em `run test`. Cobertura medida nas camadas críticas (services, guards, auth, regras de chamado, isolamento) com limite de 80%.
- **Alternativas consideradas:** Jest (padrão do Nest, mais lento e com uma ferramenta diferente por app).
- **Consequências:** `run test` exige Docker rodando (ver pergunta 2).

### ADR-015: Jobs agendados dentro da API
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** "fila: não precisa agora"; jobs: automação de chamados, leitura IMAP, vencimentos, limpeza de auditoria.
- **Decisão:** `@nestjs/schedule` dentro da API, com trava no PostgreSQL (advisory lock) para não rodar duas vezes se houver mais de uma instância.
- **Alternativas consideradas:** worker separado ou fila (Redis/BullMQ): desnecessário para o volume.
- **Consequências:** um contêiner a menos.

### ADR-016: Criptografia de dados sensíveis e gestão de segredos
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** spec 09 pede criptografia no banco e deixa a gestão de segredos ao agente.
- **Decisão:** segredos só em `.env` (fora do git), lidos e validados na inicialização (a API não sobe se faltar variável); `.env.example` com todas as variáveis sem valores reais; em produção, `.env` no servidor com permissão restrita (600). Criptografia AES-256-GCM em nível de aplicação para segredos TOTP e senhas de SMTP/IMAP salvas em configuração; tokens de sessão, convite, reset e API guardados só como hash. Dados pessoais (nome, e-mail, telefone) ficam em claro para permitir busca, protegidos por acesso e anonimização.
- **Alternativas consideradas:** cofre de segredos (Vault): infraestrutura extra sem necessidade agora.
- **Consequências:** perder a chave `ENCRYPTION_KEY` invalida MFA e senhas de integração salvas; documentar no README.

### ADR-017: LGPD: anonimização do titular
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** spec 09 pede excluir/anonimizar dados do titular.
- **Decisão:** admin anonimiza um requisitante (ou usuário interno inativo): nome vira "Titular anonimizado #id", e-mail e telefone são removidos, sessões e tokens revogados, status `ANONYMIZED`. Chamados permanecem para histórico, sem os dados pessoais do titular no cabeçalho. Ação irreversível, com confirmação, e registrada na auditoria.
- **Alternativas consideradas:** exclusão física (quebraria o histórico de chamados).
- **Consequências:** e-mails antigos já enviados não são alcançados (fora do sistema).

### ADR-018: Inventário: ativos, licenças e vencimentos
- **Data:** 2026-12-10
- **Status:** Proposta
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
- **Status:** Proposta
- **Contexto:** objetivo "ter informações opcionais dos clientes, porém importantes"; spec 06 lista nome, CNPJ, logradouro e notas.
- **Decisão:** além dos campos listados (CNPJ validado), o cliente tem uma lista de "informações adicionais" chave/valor livre (ex.: "Horário de atendimento", "Contato de emergência") e notas.
- **Alternativas consideradas:** criar vários campos fixos (inventaria requisitos).
- **Consequências:** flexível sem mudar o esquema.

### ADR-020: Base de conhecimento e GMUD
- **Data:** 2026-12-10
- **Status:** Proposta (escopo a confirmar: pergunta 3)
- **Contexto:** objetivos citam KB e GMUD, mas a spec 06 não define seus dados.
- **Decisão:**
  - KB: artigo com título, conteúdo em Markdown (renderizado com sanitização), categoria, tags, autor, datas; busca por texto (PostgreSQL full-text em português); uso interno (analista, gerente, admin).
  - GMUD: título, cliente, descrição, janela planejada (início/fim), impacto (baixo/médio/alto), plano de execução, plano de retorno, responsável, status (Rascunho, Agendada, Em execução, Concluída, Cancelada) e chamados relacionados; e-mail opcional aos requisitantes do cliente quando agendada.
- **Alternativas consideradas:** KB visível a requisitantes (não pedido); fluxo de aprovação de GMUD (não pedido).
- **Consequências:** ajustes futuros sem mudar a arquitetura.

### ADR-021: Observabilidade e formatos
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** spec 08: logs JSON, `/health`, p95 ≤ 500 ms, America/Sao_Paulo, dd/mm/aaaa.
- **Decisão:** pino (JSON) com redação de senhas, tokens, cookies e e-mails; id de correlação por requisição; `/health` (vivo) e `/health/ready` (banco). Datas guardadas em UTC e exibidas em America/Sao_Paulo, formato dd/mm/aaaa HH:mm.
- **Alternativas consideradas:** stack de métricas (Prometheus/Grafana): não pedida.
- **Consequências:** logs consultados via `docker compose logs`.

### ADR-022: Importação CSV/XLSX
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** aparece como "desejável" (spec 02) e como comando extra da CLI (spec 15).
- **Decisão:** entra na fase de desejáveis, após todas as essenciais. A CLI ganha `run import <clientes|requisitantes> <arquivo>` nessa fase, reaproveitando o mesmo serviço da API, com validação linha a linha e relatório de erros. Requisitantes importados recebem convite.
- **Alternativas consideradas:** fazer na Fundação (antecipa um desejável, contraria a spec 02).
- **Consequências:** na Fundação a CLI tem os 7 comandos padrão; `import` é adicionado depois.

### ADR-023: Git: branch `main` e envio ao remoto
- **Data:** 2026-12-10
- **Status:** Proposta (confirmar: pergunta 5)
- **Contexto:** o repositório foi criado com branch `master`; a spec 12 pede `main`, commits direto na principal, mas push "só nas branches de funcionalidade" (que não existem nesse fluxo).
- **Decisão:** renomear a branch para `main`; commits locais ao fim de cada tarefa; **não** fazer push até o responsável confirmar.
- **Alternativas consideradas:** criar branches de funcionalidade só para poder fazer push (contraria o fluxo solo).
- **Consequências:** nada sai da máquina sem autorização.

### ADR-024: Design sem telas prontas
- **Data:** 2026-12-10
- **Status:** Proposta (confirmar: pergunta 6)
- **Contexto:** spec 03 diz que há telas em `docs/design/`, mas a pasta não existe no projeto. `prompts/telas.md` indica: desktop e celular (responsivo), estilo minimalista e limpo, tema claro.
- **Decisão:** seguir o estilo de `prompts/telas.md`: interface minimalista, limpa e densa o suficiente para NOC; navegação por **barra lateral** recolhível para usuários internos e **portal simplificado** (barra superior) para requisitantes; responsiva (desktop primeiro, celular usável); referências: Linear (clareza, atalhos), Zendesk/Freshdesk (fluxo de atendimento). Se as telas forem enviadas depois, elas passam a valer.
- **Alternativas consideradas:** parar até as telas chegarem (bloquearia sem necessidade).
- **Consequências:** o catálogo `/_design` permite validar a identidade cedo.

### ADR-025: Logo: placeholder e o que evitar
- **Data:** 2026-12-10
- **Status:** Proposta
- **Contexto:** logo ainda não existe; spec 04 deixa "o que evitar" em aberto.
- **Decisão:** placeholder SVG simples (olho estilizado minimalista + "Osiris") em `assets/brand/logo.svg`. Evitar: dourado/ornamentos "egípcios" literais, hieróglifos, gradientes, sombras, mais de duas cores, traços finos que somem em 32 px.
- **Alternativas consideradas:** nenhuma.
- **Consequências:** o arquivo final só substitui o placeholder.
