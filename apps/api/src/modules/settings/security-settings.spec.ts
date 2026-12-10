import { describe, expect, it } from 'vitest';
import { DEFAULT_SECURITY_SETTINGS, parseSecuritySettings } from './security-settings';

describe('configuração de segurança', () => {
  it('padrões: senha 12, sessão 8 h, 5 tentativas, bloqueio 15 min', () => {
    expect(DEFAULT_SECURITY_SETTINGS).toEqual({
      passwordMinLength: 12,
      sessionIdleMinutes: 480,
      maxLoginAttempts: 5,
      lockMinutes: 15,
    });
  });

  it('completa campos ausentes e ignora valores inválidos', () => {
    expect(parseSecuritySettings({ maxLoginAttempts: 7 }).maxLoginAttempts).toBe(7);
    expect(parseSecuritySettings(null)).toEqual(DEFAULT_SECURITY_SETTINGS);
    expect(parseSecuritySettings({ passwordMinLength: 4 })).toEqual(DEFAULT_SECURITY_SETTINGS);
  });
});
