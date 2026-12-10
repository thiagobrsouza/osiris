# 09. Segurança e LGPD

> Dados sensíveis, privacidade e proteção. O kit já inclui boas práticas obrigatórias (OWASP Top 10, segredos fora do código).

## Tipos de dados tratados

- Dados pessoais comuns (nome, e-mail, telefone)

## Requisitos de privacidade (LGPD)

- Excluir/anonimizar dados do titular

## Controles adicionais

- Limite de tentativas / rate limiting
- Análise de dependências vulneráveis
- Autenticação em dois fatores (2FA)
- Criptografia de dados sensíveis no banco
- Cabeçalhos de segurança (CSP, HSTS)

## Gestão de segredos

`.env` fora do git, validado na inicialização; `.env.example` sem valores; em produção arquivo com permissão 600 no servidor. Criptografia AES-256-GCM para segredos TOTP e senhas de SMTP/IMAP; tokens guardados só como hash. Ver ADR-016. Anonimização LGPD: ADR-017.

## Políticas internas ou normas a seguir

OWASP Top 10 e OWASP ASVS nível 2 como referência de verificação; LGPD.

## Diretrizes para o agente

- Siga o OWASP Top 10: valide toda entrada, use consultas parametrizadas, escape saídas, proteja contra CSRF/XSS.
- Nunca coloque segredos, senhas ou chaves no código ou no git. Mantenha .env.example com todas as variáveis, sem valores reais.
- Senhas sempre com hash forte (Argon2id ou bcrypt). Nunca registre senhas, tokens ou dados pessoais em logs.
