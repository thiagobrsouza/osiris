# 10. Testes e qualidade

> Como garantir que o que foi feito funciona. Testes são o que permite ao agente trabalhar com autonomia sem quebrar o que já existe.

## Abordagem

Testes só nas partes críticas

## Tipos de teste

- Unitários
- Integração (com banco real em container)

## Cobertura mínima de código

80%

## Ferramentas de teste preferidas

Vitest (API e web), Supertest, PostgreSQL real em contêiner do docker compose (`db-test`), Testing Library, ESLint, Prettier, `tsc --noEmit`, `npm audit`. Ver ADR-014 e ADR-026.

## Verificações automáticas

- Linter
- Formatador automático
- Checagem de tipos

## Diretrizes para o agente

- Uma tarefa só está pronta quando todos os testes e verificações passam pelo comando de teste da CLI do projeto.
- Mantenha a cobertura de código mínima de 80% e faça o comando de teste falhar abaixo disso.
- Nunca desative, pule ou apague um teste para fazê-lo passar. Se um teste estiver errado, explique e corrija.
