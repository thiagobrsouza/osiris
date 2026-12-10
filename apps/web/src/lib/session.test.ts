import { describe, expect, it } from 'vitest';
import { sampleUser } from '@/test/utils';
import { homeFor, needsMfaSetup, safeNext } from './session';
import { redirectFor } from '@/features/auth/auth-gate';

describe('sessão e navegação por perfil', () => {
  it('H01: tela inicial de cada perfil', () => {
    expect(homeFor(sampleUser)).toBe('/');
    expect(homeFor({ ...sampleUser, role: 'REQUESTER' })).toBe('/portal');
    expect(homeFor({ ...sampleUser, mfaRequired: true })).toBe('/profile?mfa=setup');
  });

  it('H04: MFA obrigatório pendente só para internos', () => {
    expect(needsMfaSetup({ ...sampleUser, mfaRequired: true })).toBe(true);
    expect(needsMfaSetup({ ...sampleUser, mfaRequired: true, mfaEnabled: true })).toBe(false);
    expect(needsMfaSetup({ ...sampleUser, role: 'REQUESTER', mfaRequired: true })).toBe(false);
  });

  it('aceita só caminhos internos no ?next=', () => {
    expect(safeNext('/tickets/1')).toBe('/tickets/1');
    expect(safeNext('//evil.test')).toBeNull();
    expect(safeNext('/\\evil.test')).toBeNull();
    expect(safeNext('https://evil.test')).toBeNull();
    expect(safeNext(null)).toBeNull();
  });

  it('guarda de rotas: cada perfil fica na sua área', () => {
    const requester = { ...sampleUser, role: 'REQUESTER' as const };
    expect(redirectFor(requester, '/')).toBe('/portal');
    expect(redirectFor(requester, '/tickets')).toBe('/portal');
    expect(redirectFor(requester, '/portal')).toBeNull();
    expect(redirectFor(requester, '/profile')).toBeNull();
    expect(redirectFor(sampleUser, '/portal')).toBe('/');
    expect(redirectFor(sampleUser, '/portal/tickets/1')).toBe('/');
    expect(redirectFor(sampleUser, '/clients')).toBeNull();
    expect(redirectFor({ ...sampleUser, mfaRequired: true }, '/clients')).toBe(
      '/profile?mfa=setup',
    );
    expect(redirectFor({ ...sampleUser, mfaRequired: true }, '/profile')).toBeNull();
  });
});
