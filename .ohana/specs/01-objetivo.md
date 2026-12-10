# 01. Objetivo e escopo

> O que é o projeto, para quem e por quê. É a base de tudo: quanto mais claro, menos o agente precisa adivinhar.

## Nome do projeto

Osiris

## Resumo em uma frase

Sistema web para controle de chamados, inventário de ativos e licenças, além de base de conhecimentos

## Tipo de aplicação

Aplicação web (frontend + backend)

## Qual problema ele resolve?

Substituição de um sistema de chamados pago e muito caro. Hoje também o sistema de inventários é separado, complexo e falho. A integração com outros sistemas também é um problema, além de interfaces desatualizadas e antigas. A base de conhecimento também é um problema.

## Quem vai usar?

Analistas que atuam no NOC e usuários que abrem chamados no sistema e gostam de acompanhar seus atendimentos.

## Objetivos principais (um por linha)

- Integrar com sistemas de monitoramento como Zabbix
- Controlar ativos e associar a licenças e usuários
- Ter múltiplas empresas cadastradas com múltiplos usuários
- Possibilitar o uso de API para integrar com outros sistemas como PABX
- Ter uma base de conhecimento para diversos assuntos
- Ter informações opcionais dos clientes, porém importantes
- Possibilidade de GMUD para mudanças programadas
- Controlar período de entrada, vencimento e arquivamento de ativos e licenças
- Notificação por e-mail para vencimentos
- Fechamento automático de tickets conforme programado dentro do sistema
- Possuir um controle de configurações e ajustes no sistema
- Níveis de permissionamento bem definidos
- Dupla autenticação

## Como saberemos que deu certo? (métricas de sucesso)

- Redução de custos financeiros e operacionais. Integração com sistemas de monitoramento como Zabbix para abertura automática de chamados. Controle de inventário de ativos e licenças.

## O que NÃO faz parte do projeto (fora de escopo)

- Controle de contratos
- Preços de ativos

## Maturidade esperada desta entrega

Produto (qualidade de produção desde o início)

## Prazo ou restrições importantes

4 semanas aproximadamente. Servidores internos para hospedagem

## Diretrizes para o agente

- É produto: qualidade de produção, observabilidade e testes completos desde o início.
- Nunca implemente nada listado em "fora de escopo" sem pedido explícito.
