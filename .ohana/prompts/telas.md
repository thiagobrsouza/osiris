# Prompt para gerar as telas (Google Stitch, v0, Figma Make)

**Opcional.** O agente já consegue construir as telas a partir de `.ohana/specs/03-design.md`. Use este prompt só se quiser ver e ajustar as telas antes.

Abra https://stitch.withgoogle.com (ou https://v0.dev) e cole o texto abaixo. Gere uma tela por vez se a ferramenta preferir.
Depois exporte as imagens para `docs/design/` do projeto e liste os caminhos na etapa 3 do ohana (ou em `.ohana/specs/03-design.md`).

---

Crie o design de interface para **Osiris**: Sistema web para controle de chamados, inventário de ativos e licenças, além de base de conhecimentos

**Público:** Analistas que atuam no NOC e usuários que abrem chamados no sistema e gostam de acompanhar seus atendimentos.
**Dispositivos:** Desktop, Celular (responsivo)
**Estilo:** Minimalista e limpo; marca moderna
**Tema:** Claro
**Cores:** cor primária #0e4e41, cor secundária #49d0a7
**Tipografia:** Deixe o prompt decidir
**Idioma dos textos:** português do Brasil, tom profissional e direto (você)
**Acessibilidade:** WCAG 2.2 nível AA (recomendado): contraste adequado, foco visível, textos legíveis.

**Telas:**
1. Tela inicial
2. Login

**Funcionalidades que as telas precisam permitir:**
- Como analista, posso modificar o chamado conforme eu quiser e direcionar para outro analista caso necessário.
- Como requisitante, posso abrir chamados, consultar meus chamados, fechar e reabrir meus chamados em até 7 dias. Além disso, recebo as respostas, cobranças e posso responder os meus chamados por e-mail.
- Ao adicionar um requisitante ou analista, um invite é enviado por e-mail para ativação da conta conforme cadastrado no sistema.
- Usuários do sistema podem ou não usar mfa, isso para os analistas.
- Manter logs de atividades por 7 dias apenas.

Use dados de exemplo realistas em português. Mantenha consistência de componentes entre as telas.
