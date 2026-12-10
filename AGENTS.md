# AGENTS.md: Osiris

> Sistema web para controle de chamados, inventário de ativos e licenças, além de base de conhecimentos

Este arquivo é lido por qualquer agente de IA (Claude Code, Cursor, Copilot, Codex, Gemini CLI...).
Ele é a porta de entrada. Os detalhes estão em `.ohana/`.

## Antes de qualquer coisa

1. Leia `.ohana/specs/00-constituicao.md`: princípios inegociáveis.
2. Leia `.ohana/tarefas.md`: onde o trabalho parou.
3. Se `.ohana/tarefas.md` ainda não tiver tarefas, execute `.ohana/PROMPT-INICIAL.md` desde o começo.
4. Se já tiver, continue pela próxima tarefa pendente, seguindo o mesmo processo.

## Comunicação

- Responda sempre em **Português (Brasil)**.
- Seja direto: diga o que fez, o que falta e o que precisa do responsável.
- Agrupe perguntas numa única mensagem, numeradas, com a sua recomendação em cada uma.

## Especificações

- [`00-constituicao.md`](.ohana/specs/00-constituicao.md): princípios inegociáveis
- [`01-objetivo.md`](.ohana/specs/01-objetivo.md): Objetivo e escopo
- [`02-funcionalidades.md`](.ohana/specs/02-funcionalidades.md): Usuários e funcionalidades
- [`03-design.md`](.ohana/specs/03-design.md): Design e experiência
- [`04-identidade.md`](.ohana/specs/04-identidade.md): Identidade visual e logo
- [`05-stack.md`](.ohana/specs/05-stack.md): Linguagem e framework
- [`06-dados.md`](.ohana/specs/06-dados.md): Banco de dados
- [`07-integracoes.md`](.ohana/specs/07-integracoes.md): Autenticação e integrações
- [`08-requisitos-nao-funcionais.md`](.ohana/specs/08-requisitos-nao-funcionais.md): Requisitos não funcionais
- [`09-seguranca.md`](.ohana/specs/09-seguranca.md): Segurança e LGPD
- [`10-testes.md`](.ohana/specs/10-testes.md): Testes e qualidade
- [`11-ambientes.md`](.ohana/specs/11-ambientes.md): Docker e ambientes
- [`12-git.md`](.ohana/specs/12-git.md): Repositório Git
- [`13-cicd.md`](.ohana/specs/13-cicd.md): CI/CD e deploy
- [`14-convencoes.md`](.ohana/specs/14-convencoes.md): Convenções de código
- [`15-cli.md`](.ohana/specs/15-cli.md): CLI do projeto
- [`16-agente.md`](.ohana/specs/16-agente.md): Como o agente deve trabalhar
- [`decisoes.md`](.ohana/decisoes.md): registro de decisões (ADR)
- [`tarefas.md`](.ohana/tarefas.md): plano e andamento

## Comandos do projeto

Use sempre a CLI do projeto (`run`), nunca comandos soltos das ferramentas.
Os comandos estão descritos em `.ohana/specs/15-cli.md`. Enquanto a CLI não existir, criá-la faz parte da fundação.

## Fluxo de trabalho por tarefa

1. Pegue a próxima tarefa pendente em `.ohana/tarefas.md` e marque como `[~]` (em andamento).
2. Releia as specs relacionadas.
3. Escreva/atualize os testes, implemente, rode `run test`.
4. Marque como `[x]`, anote em uma linha o que foi feito.
5. Faça um commit seguindo o padrão: Conventional Commits (feat:, fix:, docs:...).

## Regras

- Nunca invente requisitos. Se faltar informação, siga `.ohana/specs/16-agente.md`.
- Nunca desative testes, linter ou verificações para "passar".
- Nunca coloque segredos no código; use `.env` (fora do git) e mantenha `.env.example`.
- Mudou uma decisão? Atualize a spec e `.ohana/decisoes.md` no mesmo passo.
- Mostrar um pequeno resumo de no máximo 5 linhas do mudou em cada fase. Ajustes não mencionados aqui, questionar e solicitação aprovação.

## Nunca

- Instalar dependências pagas, expor dados críticos como senhas ou tokens.
