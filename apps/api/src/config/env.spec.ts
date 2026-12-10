import { describe, expect, it } from 'vitest';
import { TEST_ENV } from '../../test/helpers/test-env';
import { InvalidEnvironmentError, loadConfig } from './env';

describe('loadConfig', () => {
  it('aceita um ambiente válido e converte tipos', () => {
    const config = loadConfig({ ...TEST_ENV });
    expect(config.API_PORT).toBe(3001);
    expect(config.SMTP_SECURE).toBe(false);
    expect(config.IMAP_HOST).toBe('');
  });

  it('lista todas as variáveis obrigatórias que faltam', () => {
    const env: Record<string, string> = { ...TEST_ENV };
    delete env.DATABASE_URL;
    delete env.SMTP_FROM;
    expect(() => loadConfig(env)).toThrow(InvalidEnvironmentError);
    try {
      loadConfig(env);
    } catch (error) {
      const problems = (error as InvalidEnvironmentError).problems;
      expect(problems).toContain('DATABASE_URL: é obrigatória');
      expect(problems).toContain('SMTP_FROM: é obrigatória');
    }
  });

  it('recusa chave de criptografia com tamanho errado', () => {
    expect(() =>
      loadConfig({ ...TEST_ENV, ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') }),
    ).toThrow(/ENCRYPTION_KEY: deve ser uma chave de 32 bytes/);
  });

  it('recusa segredo de sessão curto e porta inválida', () => {
    expect(() => loadConfig({ ...TEST_ENV, SESSION_SECRET: 'curto', API_PORT: '70000' })).toThrow(
      /SESSION_SECRET[\s\S]*API_PORT|API_PORT[\s\S]*SESSION_SECRET/,
    );
  });

  it('não aceita o marcador __GERAR__ do .env.example', () => {
    expect(() => loadConfig({ ...TEST_ENV, ENCRYPTION_KEY: '__GERAR__' })).toThrow(
      /ENCRYPTION_KEY/,
    );
  });
});
