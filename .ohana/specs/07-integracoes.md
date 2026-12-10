# 07. Autenticação e integrações

> Como os usuários entram no sistema, o que cada perfil pode fazer e com quais serviços externos o sistema conversa.

## Forma de login

- E-mail e senha

## Controle de acesso

Por perfil / papel (RBAC), com matriz de permissões em `02-funcionalidades.md` (ADR-005). Sessão em banco + cookie httpOnly (ADR-006); MFA TOTP opcional para internos (ADR-007).

## O que cada perfil pode fazer

- Administrador: pode fazer tudo no sistema
- Gerente: faz tudo que o analista faz com a possibilidade de excluir demais coisas. Pode configurar partes do sistema, mas não gerencia parte de usuários, não pode ver logs e nem modificar padrões de segurança do sistema.
- Analista: pode atuar no tratamento de chamados, gmud, kbs, ativos, licenças, clientes (pode excluir apenas chamados e gmuds). Ele pode estar associado a um ou todos os clientes.
- Requisitante: pode abrir chamados no sistema. Enxerga apenas os seus chamados, interage apenas com os seus chamados.

## Vários clientes/empresas no mesmo sistema (multi-tenant)?

Sim, dados separados por empresa. "Empresa" = Cliente do NOC (ADR-003).

## Estilo de API

REST com documentação OpenAPI

## Integrações externas (serviço: para quê)

- Por enquanto não, mas em breve tentarei integrar com 3CX e Zabbix
- E-mail: envio por SMTP e recebimento de respostas por IMAP, atrás de adapters (ADR-010)
- Acesso de sistemas externos: tokens de API com escopo (ADR-008)

## Envio de e-mails

SMTP próprio

## Diretrizes para o agente

- Isole cada integração externa atrás de uma interface própria (adapter), com implementação falsa para testes e desenvolvimento local.
- Mantenha a especificação OpenAPI sempre atualizada e acessível em ambiente de desenvolvimento.
- Isolamento entre empresas é requisito de segurança: toda consulta deve filtrar pela empresa, com testes que provem isso.
