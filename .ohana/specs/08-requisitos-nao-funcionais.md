# 08. Requisitos não funcionais

> Desempenho, disponibilidade, escala e observabilidade. São as qualidades que o sistema precisa ter, além das funções.

## Usuários simultâneos esperados

10 a 15 sempre

## Tempo de resposta esperado

Até 500 ms para 95% das requisições comuns

## Disponibilidade

Sem requisito (uso interno)

## Observabilidade

- Logs estruturados (JSON)
- Health check (/health)

## Idiomas da interface

- Português (Brasil)

## Fuso horário, moeda e formatos

America/Sao_Paulo, BRL, datas dd/mm/aaaa

## Navegadores / plataformas suportados

Últimas 2 versões de Chrome, Edge, Firefox e Safari

## Precisa funcionar offline?

Não

## Diretrizes para o agente

- Centralize os textos da interface (arquivo de mensagens) para facilitar tradução futura.
