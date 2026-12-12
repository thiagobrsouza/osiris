# 02. Usuários e funcionalidades

> Quem são os perfis de usuário e o que cada um precisa fazer. Isso vira as histórias e os critérios de aceite.

## Perfis de usuário (um por linha, com uma breve descrição)

- Administrador: pode fazer tudo no sistema
- Gerente: faz tudo que o analista faz com a possibilidade de excluir demais coisas. Pode configurar partes do sistema, mas não gerencia parte de usuários, não pode ver logs e nem modificar padrões de segurança do sistema.
- Analista: pode atuar no tratamento de chamados, gmud, kbs, ativos, licenças, clientes (pode excluir apenas chamados e gmuds). Ele pode estar associado a um ou todos os clientes.
- Requisitante: pode abrir chamados no sistema. Enxerga apenas os seus chamados, interage apenas com os seus chamados.

## Funcionalidades essenciais (obrigatórias nesta entrega)

- Como analista, posso modificar o chamado conforme eu quiser e direcionar para outro analista caso necessário.
- Como requisitante, posso abrir chamados, consultar meus chamados, fechar e reabrir meus chamados em até 7 dias. Além disso, recebo as respostas, cobranças e posso responder os meus chamados por e-mail.
- Ao adicionar um requisitante ou analista, um invite é enviado por e-mail para ativação da conta conforme cadastrado no sistema.
- Usuários do sistema podem ou não usar mfa, isso para os analistas.
- Manter logs de atividades por 7 dias apenas.

## Funcionalidades desejáveis (se der tempo)

- Integrar com Zabbix. Caso uma trigger aconteça no Zabbix, uma notificação vai direto para o cliente (zabbix -> cliente), lhe dando as opções de reconhecer ou se ele quiser, abrir um botão para abertura automática de um chamado nesse sistema (cliente -> Osiris).
- Ter um painel de plantão de analistas. O plantão é definido pelo gerente ou administrador. Cada analista é inserido dentro de uma janela de plantão. Essas definições são feitas para plantões fora do horário comercial que ocorre entre 19h e 7h, além de fins de semana.
- Ter possibilidade de emissão de relatórios de chamados. Exemplo: x chamados por cliente, top 10 solicitações etc
- Possibilidade de importar dados via csv ou xlsx

## Ideias para depois (não implementar agora)

- Possibilidade de usar a API para ser consultada pelo sistema de PABX, para que possamos ligar para o cliente de forma automática.

## Fluxos principais passo a passo

Analista cadastra cliente -> cliente tem contatos como requisitantes -> requisitante recebe e-mail para cadastro no sistema por e-mail -> requisitante é ativo no sistema

Analista cadastra fabricante -> fabricante possui modelos -> modelos possuem ativos ou licenças no sistema. Ativos podem ou não ser associados a licenças (reduzir da quantidade de forma automática)

Tickets abertos mudam de status conforme passam os dias sem atuação, tanto por parte do analista quanto por parte do requisitante. Fecham automaticamente em 7 dias sem interação.

## Regras de negócio importantes

- Os tickets podem ter seus fluxos alterados dentro das configurações de sistema conforme o administrador decidir.
- Precisa constar no chamado o período total de tempo de resolução do chamado.
- Preciso ter acesso a API para poder integrar com outros sistemas. Definir a melhor opção aqui, se gerar token, usuário leitura ou outro.

## Criar dados de exemplo para demonstração?

Sim

## Diretrizes para o agente

- Transforme cada funcionalidade essencial em história de usuário com critérios de aceite no formato Dado / Quando / Então.
- Funcionalidades desejáveis só entram depois que todas as essenciais estiverem prontas e testadas.
- Itens de "ideias para depois" servem apenas para não fechar portas na arquitetura: não implemente.

## Decisões que complementam esta spec

Interpretações registradas em [`decisoes.md`](../decisoes.md): "empresa" = Cliente (ADR-003), usuários e requisitantes na mesma tabela (ADR-004), permissões (ADR-005), fluxo de chamados configurável (ADR-029), referência visual das telas (ADR-027), respostas por e-mail via IMAP (ADR-010), auditoria (ADR-011), inventário (ADR-018), informações opcionais do cliente (ADR-019), KB e GMUD (ADR-030), alertas e inventário (ADR-031), importação (ADR-022).

**Escopo desta entrega (aprovado em 2026-12-10):** as 5 funcionalidades essenciais acima **e** os objetivos da spec 01 que têm entidades ou fluxos definidos (clientes, catálogo, ativos, licenças, vencimentos, KB, GMUD, configurações, API). Desejáveis só depois.

## Matriz de permissões

| Ação | Admin | Gerente | Analista | Requisitante |
|---|---|---|---|---|
| Gerir usuários internos (convidar, perfil, status, clientes associados, redefinir MFA) | ✅ | ❌ | ❌ | ❌ |
| Gerir requisitantes (criar, editar, convidar, inativar) | ✅ | ✅ | ✅ (clientes associados) | ❌ |
| Clientes: criar/editar | ✅ | ✅ | ✅ (associados) | ❌ |
| Chamados: ver/editar/atribuir/responder | ✅ | ✅ | ✅ (clientes associados) | Só os próprios (abrir, responder, fechar, reabrir) |
| Excluir chamados e GMUDs | ✅ | ✅ | ✅ | ❌ |
| Excluir clientes, requisitantes, ativos, licenças, catálogo, artigos | ✅ | ✅ | ❌ | ❌ |
| Ativos, licenças, catálogo, KB, GMUD: criar/editar | ✅ | ✅ | ✅ (clientes associados) | ❌ |
| Configurações de chamados, notificações e e-mail | ✅ | ✅ | ❌ | ❌ |
| Configurações de segurança (senha, sessão, bloqueio) e tokens de API | ✅ | ❌ | ❌ | ❌ |
| Ver logs de auditoria | ✅ | ❌ | ❌ | ❌ |
| Anonimizar titular (LGPD) | ✅ | ❌ | ❌ | ❌ |

"Clientes associados": o analista pode estar associado a clientes específicos ou a "todos". Tentativa fora do escopo responde **404** (não revela a existência do registro).

## Histórias e critérios de aceite

Legenda de prioridade: **E** = essencial (lista acima) · **O** = objetivo da spec 01 proposto como essencial · **D** = desejável.

### Acesso e contas

**H01 (E): Login com e-mail e senha.** Como usuário, quero entrar com e-mail e senha para acessar o sistema.
- Dado um usuário ativo, quando informa e-mail e senha corretos, então a sessão é criada e ele vai para a tela inicial do seu perfil.
- Dado e-mail ou senha incorretos, quando tenta entrar, então vê "E-mail ou senha inválidos" (sem dizer qual campo errou).
- Dado 5 falhas seguidas no mesmo e-mail, quando tenta de novo, então a conta fica bloqueada por 15 min e a tentativa é auditada.
- Dado usuário convidado (não ativado), inativo ou anonimizado, quando tenta entrar, então o acesso é negado com a mesma mensagem genérica.
- Dado sessão sem uso por mais que o tempo configurado (padrão 8 h), quando faz uma ação, então é levado ao login.
- Quando clica em "Sair", então a sessão é revogada no servidor.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: auth-login.int, security-settings.int; tela login-form.

**H02 (E): Recuperar senha.** Como usuário, quero redefinir minha senha por e-mail.
- Dado um e-mail cadastrado e ativo, quando pede a recuperação, então recebe um código de 6 dígitos, de uso único, válido por 15 min, e informa o código com a nova senha na mesma tela.
- Dado um e-mail não cadastrado, quando pede, então vê a mesma mensagem de sucesso (sem revelar se existe) e nada é enviado.
- Dado código errado, expirado ou já usado, quando informa, então vê "Código inválido ou expirado" com opção de pedir outro; após 5 erros o código é invalidado.
- Quando redefine a senha, então todas as sessões anteriores são revogadas.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: auth-password-reset.int; tela password-flows.

**H03 (E): Convite e ativação de conta.** Como admin ou analista, ao cadastrar um usuário quero que ele receba um convite por e-mail.
- Dado um novo analista/gerente/admin (cadastrado pelo admin) ou requisitante (cadastrado por analista+), quando salvo, então é criado com status "Convidado" e recebe e-mail com link válido por 72 h.
- Quando abre o link e define uma senha que cumpre a política (padrão mín. 12 caracteres, configurável, nunca menos de 8), então a conta fica "Ativa" e ele entra no sistema.
- Dado link expirado, quando abre, então vê a mensagem e quem o cadastrou pode **reenviar o convite** (o link anterior deixa de valer).
- Dado e-mail já cadastrado, quando tenta cadastrar, então vê "Já existe um usuário com este e-mail".
- ✅ **Resultado (verificação final, T050):** atendido. Provas: auth-invite.int, users.int, requesters.int; tela password-flows.

**H04 (E): MFA opcional (TOTP).** Como usuário interno, quero ativar a dupla autenticação.
- Dado analista/gerente/admin no perfil, quando ativa o MFA, então vê QR code, confirma com um código válido e recebe 10 códigos de recuperação (exibidos uma vez).
- Dado MFA ativo, quando entra com senha correta, então precisa informar o código de 6 dígitos ou um código de recuperação.
- Dado código errado 5 vezes, então a tentativa de login é cancelada e auditada.
- Dado código de recuperação já usado, quando informado, então é recusado.
- Quando desativa o MFA no perfil, então precisa confirmar com a senha atual e um código válido.
- Quando o admin marca "Ativar MFA (TOTP)" ao cadastrar ou editar um usuário interno, então esse usuário é obrigado a configurar o MFA no primeiro acesso.
- Quando o admin redefine o MFA de um usuário, então o MFA é removido e a ação é auditada.
- Requisitantes não veem a opção de MFA.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: auth-mfa.int; telas login-form e profile.

**H05 (E): Gestão de usuários internos.** Como admin, quero gerir analistas, gerentes e admins.
- Quando cria/edita um usuário, então define nome, e-mail, perfil, status e clientes associados (lista ou "todos").
- Quando arquiva um usuário, então suas sessões são revogadas e ele não entra mais; a lista mostra totais, convites pendentes e arquivados, com filtro por perfil e status.
- Dado que é o único admin ativo, quando tenta se inativar ou mudar o próprio perfil, então a ação é bloqueada.
- Dado gerente ou analista, quando acessa a gestão de usuários internos, então recebe 403.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: users.int; tela users.

### Clientes e requisitantes

**H06 (O): Clientes.** Como analista, quero cadastrar clientes.
- Quando cria um cliente com nome e CNPJ válido (dígitos verificadores), logradouro, notas e informações adicionais (chave/valor), então ele aparece na lista.
- Dado CNPJ inválido ou já cadastrado, então vê o erro no campo.
- Dado analista, quando tenta excluir um cliente, então a opção não aparece e a API responde 403.
- Quando arquivo um cliente, então ele vai para a aba "Arquivados", seus requisitantes não abrem novos chamados e ele pode ser desarquivado.
- Dado gerente/admin, quando exclui um cliente com chamados, ativos ou licenças, então é bloqueado com a orientação de arquivar em vez de excluir.
- Lista com busca por nome/CNPJ, paginação e estados vazio/carregando/erro.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: clients.int; tela clients.

**H07 (E): Requisitantes.** Como analista, quero cadastrar contatos de um cliente como requisitantes.
- Quando cadastra nome, e-mail e telefone (opcional) em um cliente, então o requisitante é criado como "Pendente" e, se "Enviar convite por e-mail" estiver marcado, recebe o convite (H03); a lista mostra status (Ativo, Pendente, Inativo) e a ação "Reenviar" convite.
- Quando inativa um requisitante, então ele não entra mais e e-mails dele não abrem/atualizam chamados.
- Dado analista não associado ao cliente, então não vê nem altera seus requisitantes (404).
- ✅ **Resultado (verificação final, T050):** atendido. Provas: requesters.int, inbound-mail.int; tela clients.

**H08 (E): Anonimização LGPD.** Como admin, quero anonimizar um titular.
- Dado um requisitante, quando o admin confirma a anonimização (ação irreversível, com digitação de confirmação), então nome, e-mail e telefone são substituídos/removidos, sessões revogadas e status "Anonimizado".
- Então os chamados continuam existindo, exibindo "Titular anonimizado #id".
- A ação é auditada sem registrar os dados removidos.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: privacy.int; tela anonymize.

### Chamados (requisitante)

**H09 (E): Abrir chamado.** Como requisitante, quero abrir um chamado.
- Quando informo assunto (obrigatório, até 200 caracteres), descrição (obrigatória) e urgência (Baixa, Média, Alta; "Crítica" só o analista define), então o chamado é criado no status "Aberto", com protocolo `INC-<n>`, vinculado ao meu cliente, e recebo e-mail de confirmação.
- Dado campos obrigatórios vazios, então vejo os erros nos campos e nada é criado.
- O analista também pode abrir chamado em nome de um requisitante (H13).
- ✅ **Resultado (verificação final, T050):** atendido. Provas: portal-tickets.int, ticket-notifications.int; tela portal.

**H10 (E): Consultar meus chamados.** Como requisitante, quero ver só os meus chamados.
- Quando acesso "Meus chamados", então vejo apenas os chamados que eu abri, com número, assunto, status, urgência, última atualização, filtro por status e busca.
- Dado o número de um chamado de outra pessoa (mesmo cliente ou não), quando tento abrir pela URL ou API, então recebo 404.
- No detalhe vejo as respostas públicas, nunca as notas internas.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: portal-tickets.int; tela portal.

**H11 (E): Responder chamado pela web.** Como requisitante, quero responder meus chamados.
- Quando envio uma resposta, então ela entra no histórico, o analista responsável é notificado por e-mail e, se o status estava "Aguardando requisitante", volta para "Em atendimento".
- Dado chamado fechado, então a caixa de resposta não aparece; vejo a opção de reabrir (H12).
- ✅ **Resultado (verificação final, T050):** atendido. Provas: portal-tickets.int, ticket-notifications.int; tela portal.

**H12 (E): Fechar e reabrir.** Como requisitante, quero fechar meu chamado e reabri-lo se necessário.
- Quando fecho um chamado aberto, então ele vai para "Fechado" e o tempo total de resolução é calculado.
- Dado chamado fechado há até 7 dias (configurável), quando reabro informando um motivo, então ele volta ao status inicial de atendimento e o analista é notificado.
- Dado chamado fechado há mais de 7 dias, então a opção de reabrir não aparece e a API responde 422 com orientação de abrir um novo chamado.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: portal-tickets.int, ticket-settings.int; tela portal.

**H13 (E): Comunicação por e-mail.** Como requisitante, quero receber as atualizações e responder por e-mail.
- Quando o analista responde publicamente, muda o status ou o sistema envia uma cobrança, então recebo e-mail com o protocolo `[INC-<n>]` no assunto e o conteúdo.
- Quando respondo esse e-mail, então em até 2 min a resposta (sem o texto citado) entra no histórico como se fosse pela web (H11).
- Dado e-mail de remetente diferente do requisitante do chamado, ou sem protocolo válido, então é ignorado e registrado nos logs técnicos (nada é criado).
- Dado resposta por e-mail a chamado fechado dentro do prazo de reabertura, então o chamado é reaberto; fora do prazo, o requisitante recebe e-mail orientando abrir novo chamado.
- Dado IMAP não configurado, então o envio continua funcionando e a tela de configurações mostra "Recebimento por e-mail desativado".
- ✅ **Resultado (verificação final, T050):** atendido (recebimento por IMAP a cada 1 min). Provas: ticket-notifications.int, inbound-mail.int, mail-settings.int.

### Chamados (analista)

**H14 (E): Fila de chamados.** Como analista, quero ver os chamados dos meus clientes.
- Quando acesso "Chamados", então vejo os chamados dos clientes associados a mim, com filtros (status, urgência, cliente, analista, "atribuídos a mim", "sem responsável"), busca e ordenação.
- Dado chamado de cliente não associado, então não aparece e o acesso direto responde 404.
- Quando abro chamado em nome de um requisitante, então escolho cliente, requisitante e, opcionalmente, um ativo vinculado, e o requisitante recebe o e-mail de confirmação.
- O topo da fila mostra totais: na fila, em atendimento, aguardando cliente.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: tickets.int; tela tickets.

**H15 (E): Modificar e direcionar chamado.** Como analista, quero alterar o chamado e direcioná-lo a outro analista.
- Quando altero assunto, prioridade, status, cliente/requisitante, ativo vinculado (do mesmo cliente) ou responsável, então a mudança é salva e registrada no histórico do chamado (quem, quando, de → para).
- Quando atribuo a outro analista, então ele recebe e-mail; só posso escolher analistas associados ao cliente do chamado.
- Quando escrevo uma resposta pública, então o requisitante recebe e-mail; quando escrevo uma nota interna, então ela só aparece para usuários internos.
- Dado edição simultânea (outro analista salvou antes), então vejo aviso de conflito e recarrego antes de salvar (controle por versão).
- Quando excluo um chamado (com confirmação), então ele e seu histórico são removidos e a exclusão é auditada.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: tickets.int, ticket-notifications.int; tela tickets.

**H16 (E): Tempo de resolução.** Como analista, quero ver o tempo total de resolução.
- Dado um chamado resolvido/fechado, então o detalhe e a lista mostram o tempo total (ex.: "2 d 4 h 15 min") da abertura até a resolução.
- Dado chamado reaberto e resolvido de novo, então o tempo soma os períodos em aberto.
- Dado chamado aberto, então mostra o tempo decorrido até agora.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: tickets-model.int, tickets.int; telas tickets e portal.

**H17 (E): Automação por inatividade e fechamento automático.** Como gerente, quero que os chamados avancem sozinhos quando não há interação.
- Dado chamado "Aberto" há 1 dia (padrão) sem mudança, então passa para o status da 1ª transição (padrão "Em atendimento").
- Dado chamado sem retorno do requisitante há 2 dias (padrão), então passa para "Aguardando retorno" e o requisitante recebe e-mail de cobrança, registrado no histórico.
- Dado chamado sem interação do requisitante há 7 dias (padrão, conforme a spec), então passa para "Encerrado sem resposta" com a nota "Encerrado automaticamente por falta de retorno" e, se a opção estiver ligada, o requisitante é avisado por e-mail.
- Quando qualquer interação acontece, então a contagem reinicia.
- O job é idempotente: rodar duas vezes não duplica cobranças nem mudanças.
- ✅ **Resultado (verificação final, T050):** atendido (job a cada 15 min, idempotente). Provas: ticket-automation.int (relógio falso).

**H18 (E): Configurar fluxo de chamados.** Como admin ou gerente, quero ajustar status e regras.
- Na tela "Definições de tickets", o status inicial "Aberto" é fixo; configuro as 3 etapas (1ª transição, sem retorno do requisitante, encerramento automático): dias e status de destino, e se o requisitante é avisado ao encerrar.
- Então vejo o resumo do fluxo (ex.: "Aberto → Em atendimento (1d) → Aguardando retorno (2d) → Encerrado sem resposta (7d)").
- Dado dias ≤ 0 ou não inteiros, então vejo erro no campo e nada é salvo.
- Quando crio/edito um status (nome, cor, categoria), então ele passa a ser usado nas telas; status em uso não pode ser excluído, só desativado.
- Quando altero o prazo de reabertura ou de fechamento automático, então vale para os próximos cálculos.
- Dado analista ou requisitante, então não acessa estas configurações (403).
- ✅ **Resultado (verificação final, T050):** atendido. Provas: ticket-settings.int; tela ticket-settings.

### Auditoria, configurações e integrações

**H19 (E): Logs de atividade (7 dias).** Como admin, quero consultar o que foi feito no sistema.
- Quando ações relevantes acontecem (login, falha de login, MFA, CRUD, exclusões, mudanças de configuração, uso de token de API), então um registro é criado com usuário, data, ação, entidade e IP, sem senhas ou tokens.
- Quando acesso "Auditoria", então filtro por usuário, ação, entidade e período.
- Dado registro com mais de 7 dias, então ele é apagado pelo job diário.
- Dado gerente, analista ou requisitante, então não acessa (403).
- ✅ **Resultado (verificação final, T050):** atendido (limpeza diária às 03:00; uso de token conforme ADR-038). Provas: audit.int, api-tokens.int; tela audit.

**H20 (O): Configurações do sistema.** Como admin, quero ajustar o sistema sem mexer no código.
- Admin e gerente, na tela "Definições de alerta": SMTP (host, porta, criptografia STARTTLS/SSL/nenhuma, usuário/remetente, nome de exibição, senha) e IMAP; senhas guardadas criptografadas e nunca exibidas de volta; prazos e destinatários dos alertas de vencimento (H25); fluxo de chamados (H18).
- Só admin: política de senha (tamanho mínimo ≥ 12), tempo de sessão, limite de tentativas de login.
- Quando clico em "Testar conexão", então vejo sucesso ou o erro do servidor SMTP (sem expor a senha).
- ✅ **Resultado (verificação final, T050):** atendido. Provas: mail-settings.int, security-settings.int, expiry-alerts.int; telas alert-settings e security-settings.

**H21 (O): Tokens de API e OpenAPI.** Como admin, quero liberar acesso à API para integrações.
- Quando crio um token com nome, escopos, clientes permitidos e expiração opcional, então ele é exibido uma única vez.
- Dada requisição com token válido, então a API responde respeitando escopos e clientes; com token inválido, expirado ou revogado, então 401; fora do escopo, 403.
- Quando revogo um token, então ele para de funcionar na hora.
- A documentação OpenAPI fica em `/api/docs` em desenvolvimento (em produção só para usuários autenticados como admin).
- ✅ **Resultado (verificação final, T050):** atendido. Provas: api-tokens.int, openapi.int; tela api-tokens.

### Inventário

**H22 (O): Catálogo: tipos, fabricantes e modelos.** Como analista, quero cadastrar o catálogo.
- Quando cadastro tipo (nome, notas), fabricante (nome, notas) e modelo (nome, fabricante, tipo, notas), então eles ficam disponíveis para ativos e licenças.
- Dado nome duplicado (mesmo fabricante, no caso de modelo), então vejo erro.
- Dado item em uso, quando gerente/admin tenta excluir, então é bloqueado com a lista do que o usa.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: catalog.int; tela catalog.

**H23 (O): Ativos.** Como analista, quero controlar os ativos dos clientes.
- Quando cadastro um ativo com hostname/nome, cliente, modelo (categoria = tipo do modelo), serial (opcional), data de entrada, garantia/expiração (opcional, ≥ entrada), responsável (requisitante do cliente, opcional), status (Em operação, Manutenção) e notas técnicas, então ele recebe o patrimônio `AST-<n>` e aparece no inventário.
- Quando arquivo um ativo, então ele sai das listas padrão e dos alertas, e pode ser consultado no filtro "Arquivados" e desarquivado.
- Lista com filtros por status, cliente, modelo, fabricante, tipo e situação (vigente, vence em 30 dias, vencido, arquivado); o detalhe mostra as licenças vinculadas.
- Quando seleciono vários ativos e uso "Vincular licenças", então associo as licenças escolhidas a todos (regras de H24).
- Dado analista não associado ao cliente, então não vê o ativo (404).
- ✅ **Resultado (verificação final, T050):** atendido. Provas: assets.int; tela assets.

**H24 (O): Licenças.** Como analista, quero controlar licenças e associá-las a ativos.
- Quando cadastro licença com software/nome, chave ou serial, quantidade (≥ 1), modelo, cliente, data de entrada, expiração e notas, então vejo "disponíveis / total" e a situação (Disponível, A vencer, Esgotada, Vencida).
- O topo mostra assentos contratados, disponíveis e licenças vencendo em 30 dias.
- Quando associo a licença a um ou mais ativos do mesmo cliente, então a quantidade disponível diminui 1 por ativo; ao desassociar, aumenta 1.
- Dado quantidade disponível menor que o número de ativos escolhidos, quando tento associar, então nada é associado e vejo "Sem licenças disponíveis".
- Dado tentativa de reduzir a quantidade abaixo do número de associações, então é bloqueada.
- Dado ativo de outro cliente, então não pode ser associado.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: licenses.int; tela licenses.

**H25 (O): Notificação de vencimentos.** Como analista, quero ser avisado antes de ativos e licenças vencerem.
- Dada licença ou garantia de ativo não arquivada que atinge o "primeiro aviso" ou o "reforço final" (padrão 30 e 7 dias, configuráveis separadamente para licenças e garantias), quando o job diário roda, então os destinatários configurados (padrão: gerentes e analistas associados ao cliente) recebem um e-mail único com a lista do dia.
- O mesmo item não gera dois avisos para o mesmo marco.
- O dashboard mostra as licenças que vencem nos próximos 30 dias.
- ✅ **Resultado (verificação final, T050):** atendido (job diário às 07:00; dashboard em barras, ADR-035). Provas: expiry-alerts.int, dashboard.int; tela internal-home.

### Conhecimento e mudanças

**H26 (O): Base de conhecimento.** Como analista, quero registrar e encontrar soluções.
- Quando crio artigo com título, conteúdo em Markdown, categoria e tags, então ele fica publicado para usuários internos.
- Quando busco um termo, então vejo os artigos relevantes (título e conteúdo, em português, ignorando acentos).
- O conteúdo é exibido sanitizado (sem scripts).
- Só gerente/admin excluem artigos.
- ✅ **Resultado (verificação final, T050):** atendido. Provas: kb.int; telas kb e markdown.

**H27 (O): GMUD.** Como analista, quero planejar mudanças programadas.
- Quando registro uma GMUD com título, cliente, analista responsável, data/hora de execução (início < fim), nível de risco (Baixo, Médio, Alto, Crítico) e descrição técnica com plano de retorno, então ela recebe o código `GMUD-<n>` e fica "Planejada".
- Quando escolho "Solicitar aprovação de requisitante" e um requisitante do cliente, então ela fica "Aguardando aprovação" e ele recebe e-mail; quando ele aprova (portal ou link) ou o analista usa "Registrar aprovação", então fica "Aprovada"; se recusar, volta para "Planejada" com o motivo no histórico.
- Quando uso "Marcar como executada", então fica "Executada"; também posso cancelar. Toda mudança fica no histórico.
- Dada GMUD que exige aprovação ainda não aprovada, então não pode ser marcada como executada.
- Posso relacionar chamados do mesmo cliente à GMUD.
- Lista com totais (programadas, aguardando aprovação, prontas para execução, risco alto/crítico) e filtros por risco e status; o dashboard mostra as próximas GMUDs; analista pode excluir GMUD (com confirmação).
- ✅ **Resultado (verificação final, T050):** atendido (janela com início e fim, ADR-036). Provas: changes.int, dashboard.int; tela changes.

### Desejáveis (depois de todas as essenciais)

**H28 (D): Integração Zabbix.** Trigger do Zabbix → notificação ao cliente com opções "Reconhecer" ou "Abrir chamado" (abre no Osiris). Critérios detalhados quando a fase começar.

**H29 (D): Painel de plantão.** Gerente/admin define janelas de plantão (19h–7h e fins de semana) e os analistas de cada janela; painel mostra quem está de plantão agora.
- ✅ **Resultado (Fase 12, T053):** atendido (detalhes no ADR-040). Provas: on-call.int; tela on-call.

**H30 (D): Relatórios de chamados.** Conforme a tela "Relatórios": visão por cliente, por período ou por analista; chamados no período, concluídos, tempo médio; "Gerar planilha" (XLSX). Top 10 solicitações.
- ✅ **Resultado (Fase 12, T052):** atendido, sem SLA (ADR-027, ADR-040). Provas: reports.int, xlsx.spec; tela reports.

**H31 (D): Importação CSV/XLSX.** Clientes e requisitantes por arquivo, pela tela e por `run import` (ADR-022), com relatório de linhas com erro e convite aos requisitantes importados.
- ✅ **Resultado (Fase 12, T051):** atendido (ADR-040). Provas: imports.int, spreadsheet.spec; tela imports.
