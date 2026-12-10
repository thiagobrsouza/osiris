# .ohana

Especificação de **Osiris**, gerada pelo kit ohana em 10/12/2026, 13:02:01.

- `ohana.json`: respostas originais. Abra o `ohana.html` do kit e use **Importar** para editar e gerar de novo.
- `PROMPT-INICIAL.md`: prompt mestre que conduz o agente.
- `specs/`: especificação (fonte da verdade). O agente também atualiza estes arquivos.
- `tarefas.md`, `decisoes.md`, `plano.md`: mantidos pelo agente.
- `prompts/`: prompts para ferramentas externas (telas, logo).

## Como começar

Abra o agente na raiz do projeto e envie:

> Leia AGENTS.md e execute .ohana/PROMPT-INICIAL.md

Para retomar em outra sessão:

> Leia AGENTS.md e .ohana/tarefas.md e continue a partir da próxima tarefa pendente.

Atenção: gerar de novo pelo kit sobrescreve as specs. Se o agente já tiver editado as specs, edite-as direto em vez de gerar novamente.
