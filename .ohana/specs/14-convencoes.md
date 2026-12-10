# 14. Convenções de código

> Padrões que mantêm o código consistente, não importa quem (ou qual agente) escreva.

## Idioma do código (variáveis, funções, classes)

Inglês

## Idioma da documentação e dos commits

Português

## Organização interna do código

Camadas (controller, service, repository)

## Guia de estilo

Padrão oficial da comunidade de cada linguagem, aplicado pelo formatador

## Documentação a manter

- README com como rodar
- Registro de decisões (ADR)
- Documentação da API

## Outras regras da equipe

- Toda lógica de negócio na camada service. Minimizar a camada controller.

## Diretrizes para o agente

- Prefira código simples e legível a soluções engenhosas. Não crie abstrações antes de precisar delas.
- Siga o formatador e o linter configurados; nunca os desative para passar.
