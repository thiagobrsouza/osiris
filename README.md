# Osiris

Sistema web para controle de chamados, inventário de ativos e licenças, GMUDs e base de conhecimento, voltado a equipes de NOC que atendem vários clientes.

> Em construção. Especificação em `.ohana/specs/`, plano em `.ohana/plano.md` e andamento em `.ohana/tarefas.md`.

## Pré-requisitos

- Node.js 26 LTS (veja `.nvmrc`)
- Docker Engine com Docker Compose v2+ (no Windows, pode ser dentro do WSL: a CLI usa `wsl docker` automaticamente)

## Começando

```bash
./run.sh setup     # Linux/macOS
./run.sh dev
```

```powershell
.\run.ps1 setup    # Windows (ou: run setup)
.\run.ps1 dev
```

A documentação completa dos comandos fica neste README ao fim da Fundação.
