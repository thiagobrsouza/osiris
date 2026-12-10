import { generate } from 'otplib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTotpSecret, totpUri, verifyTotp } from './totp';

describe('TOTP', () => {
  afterEach(() => vi.useRealTimers());

  it('gera segredo e URI para o app autenticador', () => {
    const secret = createTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+=*$/);
    const uri = totpUri(secret, 'ana@osiris.test');
    expect(uri).toMatch(/^otpauth:\/\/totp\//);
    expect(uri).toContain('issuer=Osiris');
  });

  it('H04: aceita o código atual e recusa errado ou malformado', async () => {
    const secret = createTotpSecret();
    const token = await generate({ secret });
    expect(await verifyTotp(secret, token)).toEqual(expect.any(Number));
    expect(await verifyTotp(secret, token === '000000' ? '111111' : '000000')).toBeNull();
    expect(await verifyTotp(secret, 'abc')).toBeNull();
    expect(await verifyTotp('segredo-invalido!', '123456')).toBeNull();
  });

  it('tolera 30 s de diferença de relógio, mas não 2 minutos', async () => {
    const secret = createTotpSecret();
    const now = Date.now();
    const previous = await generate({ secret, epoch: Math.floor(now / 1000) - 30 });
    const old = await generate({ secret, epoch: Math.floor(now / 1000) - 120 });
    expect(await verifyTotp(secret, previous)).not.toBeNull();
    expect(await verifyTotp(secret, old)).toBeNull();
  });

  it('anti-reuso: recusa o mesmo passo de tempo', async () => {
    const secret = createTotpSecret();
    const token = await generate({ secret });
    const step = await verifyTotp(secret, token);
    expect(await verifyTotp(secret, token, step)).toBeNull();
  });
});
