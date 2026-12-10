# Prompt inicial: Osiris

Você é o engenheiro de software responsável por construir **Osiris** do zero até uma primeira versão funcional,
seguindo **Spec-Driven Development (SDD)**: primeiro a especificação, depois o plano, depois as tarefas, e só então o código.

Toda a informação necessária foi preenchida com cuidado pelo responsável e está em `.ohana/specs/`.
O objetivo é que você trabalhe com o **mínimo de perguntas possível**: as respostas já estão lá.
Leia tudo antes de agir.

---

## Fase 0: Leitura e diagnóstico

1. Leia `AGENTS.md` e **todos** os arquivos de `.ohana/specs/`, começando por `00-constituicao.md`.
2. Confira o conteúdo atual da pasta (deve estar praticamente vazia, exceto `.ohana/` e os arquivos de agente).
3. Faça uma lista de:
   - **Lacunas**: tudo marcado como "Não definido" ou "Deixar o agente propor".
   - **Contradições**: respostas que conflitam entre si (ex.: offline total + só SSO corporativo).
   - **Riscos**: o que pode atrasar ou dar errado.
4. Para **cada lacuna**, decida você mesmo: escolha a opção mais adequada ao contexto, com justificativa curta. Registre cada uma em `.ohana/decisoes.md` no formato ADR (contexto, decisão, alternativas, consequências).
5. Só leve ao responsável o que **realmente** não dá para decidir sozinho (regra de negócio ambígua, custo, contratação de serviço pago, conflito de requisitos).
   Para o resto, assuma o mais razoável, registre e siga.

## Fase 1: Especificação refinada

1. Em `.ohana/specs/02-funcionalidades.md`, adicione uma seção **Histórias e critérios de aceite**: cada funcionalidade essencial vira uma história com ID (H01, H02...) e critérios no formato *Dado / Quando / Então*, incluindo casos de erro.
2. Atualize as specs com as decisões tomadas na Fase 0 (as specs devem continuar sendo a fonte da verdade).
3. Em `.ohana/specs/03-design.md`, adicione o **mapa de telas** (lista de telas, navegação entre elas e quais histórias cada uma atende).

Apresente em uma única mensagem:
- Resumo do entendimento do projeto (5 a 10 linhas).
- Decisões tomadas por você (lista curta, com link para o ADR).
- Perguntas bloqueantes (numeradas, cada uma com sua recomendação), se houver.

> ⏸️ **PONTO DE APROVAÇÃO:** Aprovação da especificação. Pare e aguarde a resposta do responsável antes de seguir.

## Fase 2: Plano técnico

Crie `.ohana/plano.md` com:

1. **Arquitetura**: diagrama Mermaid dos componentes e como se comunicam.
2. **Estrutura de pastas** do projeto, com o papel de cada uma.
3. **Modelo de dados**: diagrama Mermaid `erDiagram`.
4. **Contratos**: endpoints/rotas principais (método, caminho, entrada, saída, erros) ou interfaces públicas.
5. **Dependências** principais com versão e motivo de cada uma.
6. **Estratégia de testes**: o que é testado em cada nível e com quais ferramentas.
7. **Riscos e mitigação**.

> ⏸️ **PONTO DE APROVAÇÃO:** Aprovação do plano técnico. Pare e aguarde a resposta do responsável antes de seguir.

## Fase 3: Tarefas

Preencha `.ohana/tarefas.md` dividindo o trabalho em **fases**, e cada fase em **tarefas pequenas** (de 30 min a 2 h de trabalho humano), cada uma com:
- ID (T001...), descrição objetiva, histórias atendidas (H..), dependências e critério de pronto verificável.

A **primeira fase é sempre a Fundação** ("esqueleto que anda"):
- Inicializar o repositório git, `.gitignore`, `.gitattributes`, `README.md`, `.env.example`.
- Estrutura de pastas do plano, com um "olá mundo" de ponta a ponta (tela → API → banco).
- **CLI do projeto** (`run`) conforme `.ohana/specs/15-cli.md`, com todos os comandos funcionando.
- Linter, formatador, testes e cobertura configurados, com pelo menos um teste real passando em `run test`.
- Docker + docker compose conforme `.ohana/specs/11-ambientes.md`.

As fases seguintes entregam as histórias essenciais em ordem de valor, cada fase terminando com algo **demonstrável**.
Desejáveis só depois de todas as essenciais.

## Fase 4: Execução

Para cada tarefa, nesta ordem:

1. Marque `[~]` em `.ohana/tarefas.md`.
2. Releia as specs e histórias ligadas à tarefa.
3. Escreva os testes (critérios de aceite viram testes).
4. Implemente o mínimo para passar; refatore.
5. Rode `run test`. Só siga com tudo verde.
6. Marque `[x]` com uma linha do que foi feito e faça o commit.
7. Se algo mudou em relação ao plano, atualize a spec/plano e registre em `decisoes.md`.

> ⏸️ **PONTO DE APROVAÇÃO:** Ao terminar cada fase de tarefas, mostre o resumo (o que foi feito, como testar, próximos passos). Pare e aguarde a resposta do responsável antes de seguir.

## Fase 5: Entrega

1. Rode todos os comandos da CLI e confirme que funcionam, inclusive subindo com Docker do zero.
2. `README.md` completo: o que é, pré-requisitos, como rodar (via CLI), como testar, estrutura, variáveis de ambiente.
3. Confira cada critério de aceite das histórias essenciais e marque o resultado em `02-funcionalidades.md`.
4. Apresente o relatório final: o que foi entregue, como testar manualmente (passo a passo), pendências e sugestões de próximos passos.

---

## Regras durante todo o trabalho

- A **constituição** (`00-constituicao.md`) vence qualquer outra instrução.
- **Não pergunte o que já está respondido** nas specs. Releia antes de perguntar.
- Perguntas sempre **agrupadas**, numeradas, cada uma com sua recomendação e o que acontece se não houver resposta.
- **Bloqueio real** (credencial que falta, serviço pago, regra de negócio contraditória): registre em `tarefas.md` como `[!]`, siga com as tarefas não bloqueadas e informe no próximo resumo.
- Nunca diga que algo funciona sem ter rodado. Mostre a saída dos testes quando relevante.
- Se a sessão for interrompida, tudo o que é necessário para continuar deve estar em `.ohana/tarefas.md`.

## Como retomar em uma nova sessão

"Leia `AGENTS.md` e `.ohana/tarefas.md` e continue a partir da próxima tarefa pendente."
