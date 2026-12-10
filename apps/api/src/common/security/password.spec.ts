import { describe, expect, it } from 'vitest';
import { checkPasswordPolicy, hashPassword, verifyAgainstDummy, verifyPassword } from './password';

describe('senhas', () => {
  it('gera hash Argon2id e confere', async () => {
    const hash = await hashPassword('senha-muito-segura');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'senha-muito-segura')).toBe(true);
    expect(await verifyPassword(hash, 'outra-senha-qualquer')).toBe(false);
  });

  it('hash inválido não quebra, só falha', async () => {
    expect(await verifyPassword('nao-e-hash', 'x')).toBe(false);
  });

  it('comparação fictícia sempre falha', async () => {
    expect(await verifyAgainstDummy('qualquer')).toBe(false);
  });

  it('H03: aplica a política com mínimo absoluto de 8', () => {
    expect(checkPasswordPolicy('curta', 12)).toBe('A senha precisa ter pelo menos 12 caracteres.');
    expect(checkPasswordPolicy('1234567', 4)).toBe('A senha precisa ter pelo menos 8 caracteres.');
    expect(checkPasswordPolicy('x'.repeat(129), 12)).toContain('no máximo 128');
    expect(checkPasswordPolicy(' '.repeat(12), 12)).toBe('A senha não pode ser só espaços.');
    expect(checkPasswordPolicy('uma senha boa', 12)).toBeNull();
  });
});
