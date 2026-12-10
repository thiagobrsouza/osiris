import { describe, expect, it } from 'vitest';
import { formatCnpj, isValidCnpj, normalizeCnpj, withCnpjCheckDigits } from './cnpj';

describe('CNPJ', () => {
  it('H06: valida dígitos verificadores', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('11222333000181')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
    expect(isValidCnpj('11111111111111')).toBe(false);
    expect(isValidCnpj('123')).toBe(false);
  });

  it('completa, normaliza e formata', () => {
    expect(withCnpjCheckDigits('112223330001')).toBe('11222333000181');
    expect(() => withCnpjCheckDigits('1')).toThrow();
    expect(normalizeCnpj('11.222.333/0001-81')).toBe('11222333000181');
    expect(formatCnpj('11222333000181')).toBe('11.222.333/0001-81');
    expect(formatCnpj('abc')).toBe('abc');
  });
});
