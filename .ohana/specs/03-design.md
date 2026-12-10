# 03. Design e experiência

> Como o produto deve parecer e se comportar. Escolha um modelo de estilo pronto e ajuste a ficha, ou traga telas feitas em ferramentas externas.

## Qual a situação do design hoje?

Tenho protótipo/telas prontas (Figma, Stitch, imagens)

## Links ou caminhos das telas/protótipos

- `docs/design/`: 14 telas (HTML do Stitch) e `os_ris_design_system.md`. São a referência visual (ADR-027); cores da marca e tipografia conforme ADR-028.

## Modelo de estilo

Minimalismo funcional e modernismo corporativo, conforme `docs/design/os_ris_design_system.md`: superfícies em camadas tonais, bordas finas, sem sombras pesadas. Ver ADR-027.

## Densidade das telas

Usar a do modelo

## Cantos de botões e cards

Usar os do modelo

## Navegação principal

Usuários internos: barra lateral recolhível (240 px / 72 px; gaveta abaixo de 768 px) com Dashboard, Chamados, Ativos, Licenças, GMUDs, Clientes, Base de conhecimento e Configurações; Configurações tem abas (Usuários, Definições de alerta, Definições de tickets, Segurança, Tokens de API, Auditoria, Meu perfil; Relatórios na fase de desejáveis), conforme o perfil. Requisitantes: portal sem barra lateral (Meus chamados, Abrir chamado, Meu perfil). Ver ADR-027.

## Conjunto de ícones

lucide-react (gratuito, traço consistente, combina com shadcn/ui); as telas usam Material Symbols por CDN, substituídos por ícones equivalentes. Ver ADR-012 e ADR-028.

## Telas principais (uma por linha, com o que cada uma mostra)

Ver **Mapa de telas** no fim deste arquivo.

## Sensação que a interface deve passar

Confiável, ágil e organizada: informação importante primeiro, poucos cliques para atender um chamado.

## Sites ou apps de referência (e o que você gosta neles)

- As telas do responsável em `docs/design/` (referência principal).
- Linear: clareza, listas rápidas.
- Zendesk / Freshdesk: fluxo de atendimento e histórico do chamado.

## Tema de cores

Claro por padrão e escuro opcional (alternador, respeita a preferência do sistema), conforme o design system. Ver ADR-028.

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
| `color-secondary` | #49d0a7 | Destaques secundários (e primária no tema escuro, se o contraste permitir) |
| `color-success` | #16A34A | Sucesso |
| `color-warning` | #D97706 | Aviso |
| `color-danger` | #DC2626 | Erro, ações destrutivas |
| `color-info` | #0284C7 | Informação |
| `font` | Red Hat Text (títulos), Instrument Sans (texto), Source Code Pro (códigos INC/AST/GMUD); servidas localmente pelos pacotes `@fontsource-variable/*` | Tipografia (Google Fonts ou fonte local) |
| `radius` | 8px (controles), 12px (cards), 9999px (selos) | Cantos, conforme o design system |
| `space` | 4, 8, 16, 24, 32 px | Escala de espaçamento (densidade confortável) |
| superfícies e neutros | `docs/design/os_ris_design_system.md` | Fundo, cards, bordas, texto (claro e escuro) |

Ajuste os tons se necessário para garantir contraste mínimo de 4,5:1 entre texto e fundo (WCAG AA).

**Componentes base** (criar ou tematizar antes das telas): botão (primário, secundário, fantasma, perigo), campo de texto, seleção, caixa de marcação, tabela com estado vazio e carregamento, card, modal de confirmação, aviso (toast), selo de status, paginação, menu de navegação, cabeçalho de página.

**Estados obrigatórios em toda tela:** carregando, vazio (com orientação do que fazer), erro (com ação para tentar de novo) e sucesso.

## Mapa de telas

| # | Tela | Rota | Perfis | Histórias | Referência em `docs/design/` |
|---|---|---|---|---|---|
| T1 | Login (e-mail/senha, depois código MFA) | `/login` | todos | H01, H04 | login_os_ris |
| T2 | Esqueci minha senha / redefinir | `/forgot-password`, `/reset-password` | todos | H02 | recuperar_senha_os_ris |
| T3 | Ativar conta (convite) | `/activate` | todos | H03 | sem tela (seguir o padrão) |
| T4 | Meu perfil (dados, senha, MFA) | `/profile` | todos (MFA só internos) | H04 | meu_perfil_os_ris |
| T5 | Dashboard (chamados ativos, chamados por status, licenças a vencer, próximas GMUDs, chamados recentes) | `/` | internos | H14, H25, H27 | dashboard_inicial_os_ris |
| T6 | Lista de chamados (filtros, busca) | `/tickets` | internos | H14, H16 | chamados_analistas_os_ris |
| T7 | Novo chamado (em nome do requisitante) | `/tickets/new` | internos | H14 | chamados_analistas_os_ris (modal) |
| T8 | Detalhe do chamado (histórico, resposta/nota, campos, atribuição, tempo) | `/tickets/[id]` | internos | H15, H16 | chamados_analistas_os_ris (painel) |
| T9 | Portal: meus chamados | `/portal` | requisitante | H10 | meus_chamados_requisitante_os_ris |
| T10 | Portal: novo chamado | `/portal/new` | requisitante | H09 | meus_chamados_requisitante_os_ris (modal) |
| T11 | Portal: detalhe (responder, fechar, reabrir) e aprovação de GMUD | `/portal/tickets/[id]`, `/portal/changes/[id]` | requisitante | H10, H11, H12, H27 | meus_chamados_requisitante_os_ris (painel) |
| T12 | Clientes (lista) e cliente (dados, informações adicionais, abas: requisitantes, ativos, licenças, chamados, GMUDs) | `/clients`, `/clients/[id]` | internos | H06, H07, H08 | clientes_os_ris |
| T13 | Catálogo (tipos, fabricantes, modelos), acessível por Ativos | `/assets/catalog` | internos | H22 | sem tela (seguir o padrão) |
| T14 | Ativos (lista, cadastro, detalhe com licenças) | `/assets` | internos | H23, H24 | ativos_e_licen_as_os_ris |
| T15 | Licenças (lista, cadastro, detalhe com ativos associados) | `/licenses` | internos | H24 | licen_as_os_ris |
| T16 | Base de conhecimento (busca, artigo, editor) | `/kb` | internos | H26 | sem tela (seguir o padrão) |
| T17 | GMUDs (lista, cadastro, detalhe, aprovação) | `/changes` | internos | H27 | gmuds_os_ris |
| T18 | Configurações: chamados (status, regras, prazos) | `/settings/tickets` | admin, gerente | H18 | configura_es_defini_es_de_tickets_os_ris |
| T19 | Configurações: e-mail e notificações | `/settings/email` | admin, gerente | H20, H25 | configura_es_defini_es_de_alerta_os_ris |
| T20 | Configurações: segurança | `/settings/security` | admin | H20 | sem tela (seguir o padrão) |
| T21 | Usuários internos | `/settings/users` | admin | H05, H04 | configura_es_usu_rios_os_ris |
| T22 | Tokens de API | `/settings/api-tokens` | admin | H21 | sem tela (seguir o padrão) |
| T23 | Auditoria | `/settings/audit` | admin | H19 | sem tela (seguir o padrão) |
| T24 | Catálogo de design (só desenvolvimento) | `/_design` | dev | — | sem tela (seguir o padrão) |

Rotas de configurações ficam sob `/settings/*` como abas. **Navegação:** login → (requisitante) T9 · (interno) T5. T5 → T6 → T8. T9 → T11 / T10. A barra lateral leva a T6, T17, T12, T13–T15, T16, T18–T23 conforme o perfil. Links de e-mail abrem T8 (interno) ou T11 (requisitante), passando pelo login se necessário.
