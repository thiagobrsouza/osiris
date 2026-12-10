# 05. Linguagem e framework

> A base técnica. Escolha o que você ou sua equipe sabem manter. Na dúvida, deixe o agente propor: ele justifica e pede aprovação.

## Arquitetura geral

Frontend e backend separados

## Linguagem do backend

TypeScript (Node.js)

## Framework do backend

NestJS (ADR-001)

## Frontend

Next.js

## Mobile

Não há app mobile

## Versões

Usar a versão LTS/estável mais recente de cada tecnologia

## Gerenciador de pacotes

npm (workspaces), ADR-002

## Organização do código

Monorepo npm workspaces: `apps/api` (NestJS) e `apps/web` (Next.js). Ver ADR-002.

## Restrições técnicas da empresa ou do cliente

Hospedagem em servidores internos com Docker; somente dependências gratuitas/open source; desenvolvedores em Windows e Linux.

## Diretrizes para o agente

- Há escolhas técnicas em aberto: proponha até 2 opções para cada, com prós e contras, recomende uma e registre em .ohana/decisoes.md antes de criar código.
- Fixe as versões usadas (arquivos de lock, .nvmrc, .python-version, global.json etc.) para builds reproduzíveis.
