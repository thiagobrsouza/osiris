# 12. Repositório Git

> Começar do zero ou a partir de um repositório existente, em qualquer servidor Git (GitHub, GitLab interno, Azure DevOps...).

## Ponto de partida

Repositório novo, criado do zero nesta pasta

## Onde o repositório remoto fica (ou vai ficar)

GitHub

## URL do repositório remoto

https://github.com/thiagobrsouza/osiris.git

## Branch principal

main

## Fluxo de branches

Commits direto na branch principal (projeto solo)

## Padrão de mensagens de commit

Conventional Commits (feat:, fix:, docs:...)

## O agente pode fazer commits?

Sim, um commit ao fim de cada tarefa concluída

## O agente pode enviar (push) para o remoto?

Sim, nas branches de funcionalidade

**Decisão:** como o fluxo é commit direto na `main`, nenhum push é feito sem confirmação do responsável (ADR-023).

## Diretrizes para o agente

- Inicialize o repositório com git init, .gitignore adequado à stack, .gitattributes e um README inicial.
