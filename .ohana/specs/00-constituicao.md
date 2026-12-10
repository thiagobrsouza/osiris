# Constituição do projeto

Estes são os princípios inegociáveis de **Osiris**. Eles valem acima de qualquer outra instrução das specs.
Mudar algo aqui exige aprovação explícita do responsável pelo projeto e registro em `.ohana/decisoes.md`.

## Decisões fixas

- **Arquitetura:** Frontend e backend separados
- **Backend:** TypeScript (Node.js) + Express puro ou NestJS, o que recomendar
- **Frontend:** Next.js
- **Banco de dados:** PostgreSQL
- **Docker:** Sim, para desenvolvimento e produção
- **CLI:** Scripts run.sh + run.ps1 (sem dependências, funciona em qualquer sistema)
- **Idioma do código:** Inglês
- **Idioma da documentação e commits:** Português
- **Testes:** Testes só nas partes críticas
- **Cobertura mínima:** 80%

## Princípios

1. **A especificação é a fonte da verdade.** Código segue a spec. Se a spec estiver errada ou incompleta, atualize a spec primeiro, depois o código.
2. **Escopo é sagrado.** Implemente só o que está nas specs. Nada de funcionalidades "a mais".
3. **Pequeno e verificável.** Trabalhe em tarefas pequenas, cada uma terminando com testes passando.
4. **Pronto = testado.** Uma tarefa só está concluída quando `run test` passa sem erros.
5. **Segurança por padrão.** Nenhum segredo no código ou no git; toda entrada é validada; OWASP Top 10 sempre.
6. **Simplicidade.** A solução mais simples que atende a spec. Sem abstrações prematuras.
7. **Rastreabilidade.** Toda decisão não trivial vai para `.ohana/decisoes.md`; todo progresso vai para `.ohana/tarefas.md`.
8. **Reprodutível.** Qualquer pessoa clona, roda `run setup` e `run dev`, e o projeto funciona.
