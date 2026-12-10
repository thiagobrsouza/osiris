# 11. Docker e ambientes

> Como o projeto roda na máquina do desenvolvedor e nos servidores. Com Docker, qualquer pessoa sobe o projeto com um comando.

## Usar Docker?

Sim, para desenvolvimento e produção

## Docker Compose para subir tudo localmente?

Sim

## Dev Container (ambiente de desenvolvimento pronto no VS Code)?

Não

## Ambientes

- Desenvolvimento (local)
- Produção

## Sistemas operacionais dos desenvolvedores

- Windows
- Linux

## Particularidades da rede (proxy corporativo, registry interno, certificados)

DNS OK, certificados iremos usar dois métodos: lets encrypt e simular também com cloudflare (não decidido ainda se vamos usar)

**Decisão:** Caddy como proxy reverso com HTTPS automático (Let's Encrypt), compatível com Cloudflare em modo proxy. Em dev, Mailpit captura e-mails. Ver ADR-013.

**Docker no Windows:** Docker Engine dentro do WSL; a CLI usa `wsl docker` quando não há Docker no Windows (ADR-026).

## Diretrizes para o agente

- Dockerfile multi-stage, imagem final enxuta, usuário não-root e health check.
- Um único comando da CLI deve subir todo o ambiente local com docker compose, com dados de exemplo quando previsto.
- Há desenvolvedores no Windows: tudo precisa funcionar no PowerShell (cuidado com fim de linha CRLF, caminhos e permissões; configure .gitattributes).
