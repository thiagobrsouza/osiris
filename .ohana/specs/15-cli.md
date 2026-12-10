# 15. CLI do projeto

> Os comandos simples que qualquer pessoa usa para rodar o projeto: iniciar, testar, construir. O agente cria essa CLI na fundação do projeto.

## Formato da CLI

Scripts run.sh + run.ps1 (sem dependências, funciona em qualquer sistema)

## Nome do comando

run

## Comandos

- setup
- start
- dev
- test
- lint
- build
- help

## Comandos extras (nome: o que faz)

- Importar clientes e requisitantes por csv ou xslx


## Contrato da CLI

Formato: **Scripts run.sh + run.ps1 (sem dependências, funciona em qualquer sistema)**. Nome do comando: `run`.

Crie `run.sh` (Linux/macOS, com permissão de execução) e `run.ps1` (Windows/PowerShell) com o MESMO comportamento. Uso: `./run.sh <comando>` e `.\run.ps1 <comando>`. Se possível, crie também `run.cmd` que chama o .ps1.

| Comando | O que faz |
|---|---|
| `setup` | Prepara o ambiente do zero: verifica pré-requisitos, instala dependências, cria `.env` a partir de `.env.example` e prepara o banco. |
| `start` | Sobe a aplicação completa como em produção (local). |
| `dev` | Sobe em modo desenvolvimento, com recarga automática. |
| `test` | Roda TODAS as verificações: lint, tipos, testes e cobertura. Sai com erro se algo falhar. |
| `lint` | Roda o linter e a checagem de tipos. |
| `build` | Gera os artefatos de produção (e a imagem Docker, se houver). |
| `help` | Lista todos os comandos com uma descrição curta (também é o padrão sem argumentos). |
| `admin:create <nome> <e-mail>` | Cadastra o primeiro administrador (ou outro) e envia o convite por e-mail para ele definir a senha; nunca recebe senha por argumento (ADR-033). |
| `import <clientes\|requisitantes> <arquivo>` | Importa clientes e requisitantes de CSV/XLSX (adicionado na fase de desejáveis, ADR-022). |

Regras da CLI:

- Sem argumentos ou com `help`, lista os comandos.
- Mensagens claras em português; erros explicam o que fazer.
- Código de saída diferente de zero quando algo falha (o CI depende disso).
- O README documenta todos os comandos.
- Pipelines de CI chamam estes mesmos comandos.
