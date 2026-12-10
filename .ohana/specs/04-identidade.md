# 04. Identidade visual e logo

> Cores, tipografia, tom de voz e logo. Se ainda não houver logo, o kit gera um prompt pronto para criar um.

## Já existe logo?

Não, vou gerar com o prompt do kit

## Caminho do logo no projeto

assets/brand/logo.svg

## Personalidade da marca

- Moderna

## Estilo do logo

Símbolo + nome

## Ideias, símbolos ou elementos para o logo

Logo simples, algo que imite um pouco a base do deus egipcio Osíris. Como o setro ou aquele objeto que usam na cabeça. Ou até mesmo o famoso olho egípcio. Tem que ser algo minimalista e não complexo, nem grande.

## O que evitar (cores, símbolos, estilos)

Dourado e ornamentos "egípcios" literais, hieróglifos, gradientes, sombras, mais de duas cores, traços finos que somem em 32 px. Ver ADR-025.

## Cor primária

#0e4e41

## Cor secundária

#49d0a7

## Tipografia

Red Hat Text (títulos), Instrument Sans (texto), Source Code Pro (códigos), conforme as telas (ADR-028)

## Tom de voz dos textos da interface

Profissional e direto (você)

## Diretrizes para o agente

- O logo ainda não existe: use um placeholder em assets/brand/logo.svg e mantenha o caminho, para que o arquivo final só substitua o placeholder.
- Use as cores da marca como tokens de design (ex.: --color-primary), nunca valores repetidos no código.
