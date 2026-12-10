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

Interpretações registradas em [`decisoes.md`](../decisoes.md): "empresa" = Cliente (ADR-003), usuários e requisitantes na mesma tabela (ADR-004), permissões (ADR-005), fluxo de chamados configurável (ADR-009), respostas por e-mail via IMAP (ADR-010), auditoria (ADR-011), inventário (ADR-018), informações opcionais do cliente (ADR-019), KB e GMUD (ADR-020), importação (ADR-022).

**Escopo desta entrega (proposto, aguardando aprovação):** as 5 funcionalidades essenciais acima **e** os objetivos da spec 01 que têm entidades ou fluxos definidos (clientes, catálogo, ativos, licenças, vencimentos, KB, GMUD, configurações, API). Desejáveis só depois.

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

**H02 (E): Recuperar senha.** Como usuário, quero redefinir minha senha por e-mail.
- Dado um e-mail cadastrado e ativo, quando pede a recuperação, então recebe um link de uso único válido por 1 h.
- Dado um e-mail não cadastrado, quando pede, então vê a mesma mensagem de sucesso (sem revelar se existe) e nada é enviado.
- Dado link expirado ou já usado, quando abre, então vê "Link inválido ou expirado" com opção de pedir outro.
- Quando redefine a senha, então todas as sessões anteriores são revogadas.

**H03 (E): Convite e ativação de conta.** Como admin ou analista, ao cadastrar um usuário quero que ele receba um convite por e-mail.
- Dado um novo analista/gerente/admin (cadastrado pelo admin) ou requisitante (cadastrado por analista+), quando salvo, então é criado com status "Convidado" e recebe e-mail com link válido por 72 h.
- Quando abre o link e define uma senha que cumpre a política (mín. 12 caracteres), então a conta fica "Ativa" e ele entra no sistema.
- Dado link expirado, quando abre, então vê a mensagem e quem o cadastrou pode **reenviar o convite** (o link anterior deixa de valer).
- Dado e-mail já cadastrado, quando tenta cadastrar, então vê "Já existe um usuário com este e-mail".

**H04 (E): MFA opcional (TOTP).** Como usuário interno, quero ativar a dupla autenticação.
- Dado analista/gerente/admin no perfil, quando ativa o MFA, então vê QR code, confirma com um código válido e recebe 10 códigos de recuperação (exibidos uma vez).
- Dado MFA ativo, quando entra com senha correta, então precisa informar o código de 6 dígitos ou um código de recuperação.
- Dado código errado 5 vezes, então a tentativa de login é cancelada e auditada.
- Dado código de recuperação já usado, quando informado, então é recusado.
- Quando o admin redefine o MFA de um usuário, então o MFA é removido e a ação é auditada.
- Requisitantes não veem a opção de MFA.

**H05 (E): Gestão de usuários internos.** Como admin, quero gerir analistas, gerentes e admins.
- Quando cria/edita um usuário, então define nome, e-mail, perfil, status e clientes associados (lista ou "todos").
- Quando inativa um usuário, então suas sessões são revogadas e ele não entra mais.
- Dado que é o único admin ativo, quando tenta se inativar ou mudar o próprio perfil, então a ação é bloqueada.
- Dado gerente ou analista, quando acessa a gestão de usuários internos, então recebe 403.

### Clientes e requisitantes

**H06 (O): Clientes.** Como analista, quero cadastrar clientes.
- Quando cria um cliente com nome e CNPJ válido (dígitos verificadores), logradouro, notas e informações adicionais (chave/valor), então ele aparece na lista.
- Dado CNPJ inválido ou já cadastrado, então vê o erro no campo.
- Dado analista, quando tenta excluir um cliente, então a opção não aparece e a API responde 403.
- Dado gerente/admin, quando exclui um cliente com chamados, ativos ou licenças, então é bloqueado com a orientação de inativar em vez de excluir.
- Lista com busca por nome/CNPJ, paginação e estados vazio/carregando/erro.

**H07 (E): Requisitantes.** Como analista, quero cadastrar contatos de um cliente como requisitantes.
- Quando cadastra nome, e-mail e telefone (opcional) em um cliente, então o requisitante é criado como "Convidado" e recebe o convite (H03).
- Quando inativa um requisitante, então ele não entra mais e e-mails dele não abrem/atualizam chamados.
- Dado analista não associado ao cliente, então não vê nem altera seus requisitantes (404).

**H08 (E): Anonimização LGPD.** Como admin, quero anonimizar um titular.
- Dado um requisitante, quando o admin confirma a anonimização (ação irreversível, com digitação de confirmação), então nome, e-mail e telefone são substituídos/removidos, sessões revogadas e status "Anonimizado".
- Então os chamados continuam existindo, exibindo "Titular anonimizado #id".
- A ação é auditada sem registrar os dados removidos.

### Chamados (requisitante)

**H09 (E): Abrir chamado.** Como requisitante, quero abrir um chamado.
- Quando informo assunto (obrigatório, até 200 caracteres), descrição (obrigatória) e urgência (Baixa, Média, Alta, Crítica), então o chamado é criado no status inicial, com número `OS-<n>`, vinculado ao meu cliente, e recebo e-mail de confirmação.
- Dado campos obrigatórios vazios, então vejo os erros nos campos e nada é criado.
- O analista também pode abrir chamado em nome de um requisitante (H13).

**H10 (E): Consultar meus chamados.** Como requisitante, quero ver só os meus chamados.
- Quando acesso "Meus chamados", então vejo apenas os chamados que eu abri, com número, assunto, status, urgência, última atualização, filtro por status e busca.
- Dado o número de um chamado de outra pessoa (mesmo cliente ou não), quando tento abrir pela URL ou API, então recebo 404.
- No detalhe vejo as respostas públicas, nunca as notas internas.

**H11 (E): Responder chamado pela web.** Como requisitante, quero responder meus chamados.
- Quando envio uma resposta, então ela entra no histórico, o analista responsável é notificado por e-mail e, se o status estava "Aguardando requisitante", volta para "Em atendimento".
- Dado chamado fechado, então a caixa de resposta não aparece; vejo a opção de reabrir (H12).

**H12 (E): Fechar e reabrir.** Como requisitante, quero fechar meu chamado e reabri-lo se necessário.
- Quando fecho um chamado aberto, então ele vai para "Fechado" e o tempo total de resolução é calculado.
- Dado chamado fechado há até 7 dias (configurável), quando reabro informando um motivo, então ele volta ao status inicial de atendimento e o analista é notificado.
- Dado chamado fechado há mais de 7 dias, então a opção de reabrir não aparece e a API responde 422 com orientação de abrir um novo chamado.

**H13 (E): Comunicação por e-mail.** Como requisitante, quero receber as atualizações e responder por e-mail.
- Quando o analista responde publicamente, muda o status ou o sistema envia uma cobrança, então recebo e-mail com o número `[OS-<n>]` no assunto e o conteúdo.
- Quando respondo esse e-mail, então em até 2 min a resposta (sem o texto citado) entra no histórico como se fosse pela web (H11).
- Dado e-mail de remetente diferente do requisitante do chamado, ou sem número válido, então é ignorado e registrado nos logs técnicos (nada é criado).
- Dado resposta por e-mail a chamado fechado dentro do prazo de reabertura, então o chamado é reaberto; fora do prazo, o requisitante recebe e-mail orientando abrir novo chamado.
- Dado IMAP não configurado, então o envio continua funcionando e a tela de configurações mostra "Recebimento por e-mail desativado".

### Chamados (analista)

**H14 (E): Fila de chamados.** Como analista, quero ver os chamados dos meus clientes.
- Quando acesso "Chamados", então vejo os chamados dos clientes associados a mim, com filtros (status, urgência, cliente, analista, "atribuídos a mim", "sem responsável"), busca e ordenação.
- Dado chamado de cliente não associado, então não aparece e o acesso direto responde 404.
- Quando abro chamado em nome de um requisitante, então escolho cliente e requisitante e o requisitante recebe o e-mail de confirmação.

**H15 (E): Modificar e direcionar chamado.** Como analista, quero alterar o chamado e direcioná-lo a outro analista.
- Quando altero assunto, urgência, status, cliente/requisitante ou responsável, então a mudança é salva e registrada no histórico do chamado (quem, quando, de → para).
- Quando atribuo a outro analista, então ele recebe e-mail; só posso escolher analistas associados ao cliente do chamado.
- Quando escrevo uma resposta pública, então o requisitante recebe e-mail; quando escrevo uma nota interna, então ela só aparece para usuários internos.
- Dado edição simultânea (outro analista salvou antes), então vejo aviso de conflito e recarrego antes de salvar (controle por versão).
- Quando excluo um chamado (com confirmação), então ele e seu histórico são removidos e a exclusão é auditada.

**H16 (E): Tempo de resolução.** Como analista, quero ver o tempo total de resolução.
- Dado um chamado resolvido/fechado, então o detalhe e a lista mostram o tempo total (ex.: "2 d 4 h 15 min") da abertura até a resolução.
- Dado chamado reaberto e resolvido de novo, então o tempo soma os períodos em aberto.
- Dado chamado aberto, então mostra o tempo decorrido até agora.

**H17 (E): Automação por inatividade e fechamento automático.** Como gerente, quero que os chamados avancem sozinhos quando não há interação.
- Dado chamado em "Aguardando requisitante" sem resposta há 2 e 5 dias (padrão), então o requisitante recebe e-mail de cobrança, registrado no histórico.
- Dado chamado aberto sem nenhuma interação (requisitante ou analista) há 7 dias, então ele é fechado automaticamente com a nota "Fechado automaticamente por inatividade" e o requisitante é avisado.
- Dado chamado "Novo" sem atuação de analista há 1 dia (padrão), então os gerentes recebem alerta por e-mail.
- Quando qualquer interação acontece, então a contagem reinicia.
- O job é idempotente: rodar duas vezes não duplica cobranças nem mudanças.

**H18 (E): Configurar fluxo de chamados.** Como admin ou gerente, quero ajustar status e regras.
- Quando crio/edito um status (nome, cor, ordem, categoria), então ele passa a ser usado nas telas.
- Dado status em uso, quando tento excluí-lo, então é bloqueado; posso apenas desativá-lo para novos usos.
- Quando crio/edito uma regra (status de origem, dias sem interação, ação: mudar status e/ou enviar cobrança/alerta), então o job passa a aplicá-la.
- Quando altero o prazo de reabertura ou de fechamento automático, então vale para os próximos cálculos.
- Dado analista ou requisitante, então não acessa estas configurações (403).

### Auditoria, configurações e integrações

**H19 (E): Logs de atividade (7 dias).** Como admin, quero consultar o que foi feito no sistema.
- Quando ações relevantes acontecem (login, falha de login, MFA, CRUD, exclusões, mudanças de configuração, uso de token de API), então um registro é criado com usuário, data, ação, entidade e IP, sem senhas ou tokens.
- Quando acesso "Auditoria", então filtro por usuário, ação, entidade e período.
- Dado registro com mais de 7 dias, então ele é apagado pelo job diário.
- Dado gerente, analista ou requisitante, então não acessa (403).

**H20 (O): Configurações do sistema.** Como admin, quero ajustar o sistema sem mexer no código.
- Admin e gerente: e-mail (remetente, SMTP, IMAP: senhas guardadas criptografadas e nunca exibidas de volta), prazos de notificação de vencimento, fluxo de chamados (H18).
- Só admin: política de senha (tamanho mínimo ≥ 12), tempo de sessão, limite de tentativas de login.
- Quando testo o envio de e-mail, então recebo um e-mail de teste ou vejo o erro do servidor SMTP.

**H21 (O): Tokens de API e OpenAPI.** Como admin, quero liberar acesso à API para integrações.
- Quando crio um token com nome, escopos, clientes permitidos e expiração opcional, então ele é exibido uma única vez.
- Dada requisição com token válido, então a API responde respeitando escopos e clientes; com token inválido, expirado ou revogado, então 401; fora do escopo, 403.
- Quando revogo um token, então ele para de funcionar na hora.
- A documentação OpenAPI fica em `/api/docs` em desenvolvimento (em produção só para usuários autenticados como admin).

### Inventário

**H22 (O): Catálogo: tipos, fabricantes e modelos.** Como analista, quero cadastrar o catálogo.
- Quando cadastro tipo (nome, notas), fabricante (nome, notas) e modelo (nome, fabricante, tipo, notas), então eles ficam disponíveis para ativos e licenças.
- Dado nome duplicado (mesmo fabricante, no caso de modelo), então vejo erro.
- Dado item em uso, quando gerente/admin tenta excluir, então é bloqueado com a lista do que o usa.

**H23 (O): Ativos.** Como analista, quero controlar os ativos dos clientes.
- Quando cadastro um ativo com nome, cliente, modelo, data de entrada, data de expiração (opcional, ≥ entrada), responsável (requisitante do cliente, opcional) e notas, então ele aparece no inventário do cliente.
- Quando arquivo um ativo, então ele sai das listas padrão e dos alertas, e pode ser consultado no filtro "Arquivados" e desarquivado.
- Lista com filtros por cliente, modelo, fabricante, tipo, situação (vigente, vence em 30 dias, vencido, arquivado).
- Dado analista não associado ao cliente, então não vê o ativo (404).

**H24 (O): Licenças.** Como analista, quero controlar licenças e associá-las a ativos.
- Quando cadastro licença com nome, número de série, quantidade (≥ 1), modelo, cliente, data de entrada, expiração e notas, então vejo a quantidade disponível.
- Quando associo a licença a um ativo do mesmo cliente, então a quantidade disponível diminui 1; ao desassociar, aumenta 1.
- Dado quantidade disponível 0, quando tento associar, então é bloqueado com "Sem licenças disponíveis".
- Dado tentativa de reduzir a quantidade abaixo do número de associações, então é bloqueada.
- Dado ativo de outro cliente, então não pode ser associado.

**H25 (O): Notificação de vencimentos.** Como analista, quero ser avisado antes de ativos e licenças vencerem.
- Dado ativo/licença não arquivado que vence em 30, 7 ou 1 dia (configurável), quando o job diário roda, então os analistas associados ao cliente e os gerentes recebem um e-mail único com a lista do dia.
- O mesmo item não gera dois avisos para o mesmo marco.
- O painel inicial do analista mostra os itens que vencem nos próximos 30 dias.

### Conhecimento e mudanças

**H26 (O): Base de conhecimento.** Como analista, quero registrar e encontrar soluções.
- Quando crio artigo com título, conteúdo em Markdown, categoria e tags, então ele fica publicado para usuários internos.
- Quando busco um termo, então vejo os artigos relevantes (título e conteúdo, em português, ignorando acentos).
- O conteúdo é exibido sanitizado (sem scripts).
- Só gerente/admin excluem artigos.

**H27 (O): GMUD.** Como analista, quero planejar mudanças programadas.
- Quando crio uma GMUD com título, cliente, descrição, janela (início < fim), impacto, plano de execução, plano de retorno e responsável, então ela fica como "Rascunho".
- Quando a agendo, então posso (opcional) avisar por e-mail os requisitantes ativos do cliente com a janela e o impacto.
- Quando mudo o status (Agendada → Em execução → Concluída/Cancelada), então a mudança fica no histórico.
- Posso relacionar chamados do mesmo cliente à GMUD.
- Lista e calendário simples das próximas janelas; analista pode excluir GMUD (com confirmação).

### Desejáveis (depois de todas as essenciais)

**H28 (D): Integração Zabbix.** Trigger do Zabbix → notificação ao cliente com opções "Reconhecer" ou "Abrir chamado" (abre no Osiris). Critérios detalhados quando a fase começar.

**H29 (D): Painel de plantão.** Gerente/admin define janelas de plantão (19h–7h e fins de semana) e os analistas de cada janela; painel mostra quem está de plantão agora.

**H30 (D): Relatórios de chamados.** Ex.: chamados por cliente, top 10 solicitações, por período; exportação CSV.

**H31 (D): Importação CSV/XLSX.** Clientes e requisitantes por arquivo, pela tela e por `run import` (ADR-022), com relatório de linhas com erro e convite aos requisitantes importados.
