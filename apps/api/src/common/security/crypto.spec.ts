import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  hmacSha256,
  randomDigits,
  randomToken,
  safeEqual,
  sha256,
} from './crypto';

const KEY = randomBytes(32).toString('base64');

describe('crypto', () => {
  it('criptografa e descriptografa (AES-256-GCM, IV aleatório)', () => {
    const a = encryptSecret('segredo TOTP', KEY);
    const b = encryptSecret('segredo TOTP', KEY);
    expect(a.equals(b)).toBe(false);
    expect(decryptSecret(a, KEY)).toBe('segredo TOTP');
  });

  it('recusa dado adulterado, chave errada ou formato desconhecido', () => {
    const payload = encryptSecret('x', KEY);
    payload[payload.length - 1]! ^= 1;
    expect(() => decryptSecret(payload, KEY)).toThrow();
    expect(() =>
      decryptSecret(encryptSecret('x', KEY), randomBytes(32).toString('base64')),
    ).toThrow();
    expect(() => decryptSecret(Buffer.from([9, 1, 2]), KEY)).toThrow('formato desconhecido');
  });

  it('gera tokens, códigos e hashes', () => {
    expect(randomToken()).toMatch(/^[\w-]{43}$/);
    expect(randomDigits(6)).toMatch(/^\d{6}$/);
    expect(sha256('a')).toHaveLength(64);
    expect(hmacSha256('a', 's')).toBe(hmacSha256('a', 's'));
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'ab')).toBe(false);
  });
});
