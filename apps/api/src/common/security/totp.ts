import { generateSecret, generateURI, verify } from 'otplib';

/** TOTP (RFC 6238): SHA-1, 6 dígitos, 30 s, compatível com Google Authenticator/Authy (ADR-007). */
export function createTotpSecret(): string {
  return generateSecret();
}

export function totpUri(secret: string, label: string): string {
  return generateURI({ issuer: 'Osiris', label, secret });
}

/**
 * Confere o código aceitando 1 passo de diferença de relógio (±30 s).
 * Com `afterTimeStep`, recusa códigos já usados (anti-reuso). Devolve o passo aceito ou null.
 */
export async function verifyTotp(
  secret: string,
  token: string,
  afterTimeStep?: number | null,
): Promise<number | null> {
  if (!/^\d{6}$/.test(token)) return null;
  try {
    const result = await verify({
      secret,
      token,
      epochTolerance: 30,
      ...(afterTimeStep != null ? { afterTimeStep } : {}),
    });
    return result.valid && 'timeStep' in result ? result.timeStep : null;
  } catch {
    return null;
  }
}
