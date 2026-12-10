# 03. Design e experiência

> Como o produto deve parecer e se comportar. Escolha um modelo de estilo pronto e ajuste a ficha, ou traga telas feitas em ferramentas externas.

## Qual a situação do design hoje?

Tenho protótipo/telas prontas (Figma, Stitch, imagens)

## Links ou caminhos das telas/protótipos

- docs/design/ (pasta ainda não existe no projeto; até as telas chegarem vale o ADR-024)

## Modelo de estilo

Minimalista e limpo, com densidade adequada a NOC (tabelas compactas, filtros visíveis). Ver ADR-024.

## Densidade das telas

Usar a do modelo

## Cantos de botões e cards

Usar os do modelo

## Navegação principal

Usuários internos: barra lateral recolhível (Início, Chamados, GMUD, Clientes, Inventário, Base de conhecimento, Configurações, Auditoria), conforme o perfil. Requisitantes: portal com barra superior (Meus chamados, Novo chamado, Perfil). Ver ADR-024.

## Conjunto de ícones

lucide-react (gratuito, traço consistente, combina com shadcn/ui). Ver ADR-012.

## Telas principais (uma por linha, com o que cada uma mostra)

Ver **Mapa de telas** no fim deste arquivo.

## Sensação que a interface deve passar

Confiável, ágil e organizada: informação importante primeiro, poucos cliques para atender um chamado.

## Sites ou apps de referência (e o que você gosta neles)

- Linear: clareza, listas rápidas, atalhos.
- Zendesk / Freshdesk: fluxo de atendimento e histórico do chamado.

## Tema de cores

Claro (tokens permitem tema escuro no futuro).

## Dispositivos-alvo

Desktop primeiro; celular responsivo e usável (principalmente o portal do requisitante).

## Biblioteca de componentes

shadcn/ui (Radix) + Tailwind CSS, tematizados pelos tokens abaixo. Ver ADR-012.

## Acessibilidade

WCAG 2.2 nível AA (recomendado)

## Diretrizes para o agente

- Siga as telas fornecidas fielmente. Se algo não couber na stack, avise antes de mudar.
- Crie uma página interna de catálogo (ex.: rota /_design, só em desenvolvimento) mostrando cores, tipografia e todos os componentes base, para validação visual rápida.
- Crie componentes reutilizáveis e tokens de design (cores, fontes, espaçamentos) centralizados, nunca valores soltos no código.

## Design system

Montado a partir da identidade visual, com cores/fontes da identidade visual (04-identidade.md) substituindo as do modelo.
Implemente estes valores como tokens (variáveis CSS ou tema da biblioteca). Nenhuma cor, fonte ou espaçamento solto no código.

| Token | Valor | Uso |
|---|---|---|
| `color-primary` | #0e4e41 | Ações principais, links, foco |
| `color-secondary` | #49d0a7 | Destaques secundários |
| `color-success` | #16A34A | Sucesso |
| `color-warning` | #D97706 | Aviso |
| `color-danger` | #DC2626 | Erro, ações destrutivas |
| `color-info` | #0284C7 | Informação |
| `font` | Inter (local, via `next/font`) | Tipografia (Google Fonts ou fonte local) |
| `radius` | 8px | Cantos de botões, campos e cards |
| `space` | 4, 8, 16, 24, 32 px | Escala de espaçamento (densidade confortável) |

Ajuste os tons se necessário para garantir contraste mínimo de 4,5:1 entre texto e fundo (WCAG AA).

**Componentes base** (criar ou tematizar antes das telas): botão (primário, secundário, fantasma, perigo), campo de texto, seleção, caixa de marcação, tabela com estado vazio e carregamento, card, modal de confirmação, aviso (toast), selo de status, paginação, menu de navegação, cabeçalho de página.

**Estados obrigatórios em toda tela:** carregando, vazio (com orientação do que fazer), erro (com ação para tentar de novo) e sucesso.

## Mapa de telas

| # | Tela | Rota | Perfis | Histórias |
|---|---|---|---|---|
| T1 | Login (e-mail/senha, depois código MFA) | `/login` | todos | H01, H04 |
| T2 | Esqueci minha senha / redefinir | `/forgot-password`, `/reset-password` | todos | H02 |
| T3 | Ativar conta (convite) | `/activate` | todos | H03 |
| T4 | Meu perfil (dados, senha, MFA) | `/profile` | todos (MFA só internos) | H04 |
| T5 | Início do analista (meus chamados, sem responsável, vencimentos 30 d, próximas GMUDs) | `/` | internos | H14, H25, H27 |
| T6 | Lista de chamados (filtros, busca) | `/tickets` | internos | H14, H16 |
| T7 | Novo chamado (em nome do requisitante) | `/tickets/new` | internos | H14 |
| T8 | Detalhe do chamado (histórico, resposta/nota, campos, atribuição, tempo) | `/tickets/[id]` | internos | H15, H16 |
| T9 | Portal: meus chamados | `/portal` | requisitante | H10 |
| T10 | Portal: novo chamado | `/portal/new` | requisitante | H09 |
| T11 | Portal: detalhe (responder, fechar, reabrir) | `/portal/tickets/[id]` | requisitante | H10, H11, H12 |
| T12 | Clientes (lista) e cliente (dados, informações adicionais, abas: requisitantes, ativos, licenças, chamados, GMUDs) | `/clients`, `/clients/[id]` | internos | H06, H07, H08 |
| T13 | Catálogo (tipos, fabricantes, modelos) | `/inventory/catalog` | internos | H22 |
| T14 | Ativos (lista, cadastro, detalhe com licenças) | `/inventory/assets` | internos | H23, H24 |
| T15 | Licenças (lista, cadastro, detalhe com ativos associados) | `/inventory/licenses` | internos | H24 |
| T16 | Base de conhecimento (busca, artigo, editor) | `/kb` | internos | H26 |
| T17 | GMUDs (lista/calendário, cadastro, detalhe) | `/changes` | internos | H27 |
| T18 | Configurações: chamados (status, regras, prazos) | `/settings/tickets` | admin, gerente | H18 |
| T19 | Configurações: e-mail e notificações | `/settings/email` | admin, gerente | H20, H25 |
| T20 | Configurações: segurança | `/settings/security` | admin | H20 |
| T21 | Usuários internos | `/settings/users` | admin | H05, H04 |
| T22 | Tokens de API | `/settings/api-tokens` | admin | H21 |
| T23 | Auditoria | `/audit` | admin | H19 |
| T24 | Catálogo de design (só desenvolvimento) | `/_design` | dev | — |

**Navegação:** login → (requisitante) T9 · (interno) T5. T5 → T6 → T8. T9 → T11 / T10. A barra lateral leva a T6, T17, T12, T13–T15, T16, T18–T23 conforme o perfil. Links de e-mail abrem T8 (interno) ou T11 (requisitante), passando pelo login se necessário.
