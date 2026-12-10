import { hash, verify } from '@node-rs/argon2';

/** Algorithm.Argon2id (const enum do pacote, não acessível com isolatedModules). */
const ARGON2ID = 2;

/** Parâmetros Argon2id (OWASP: m=19 MiB, t=2, p=1). */
const ARGON2_OPTIONS = {
  algorithm: ARGON2ID,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

/** Nunca menos de 8 caracteres, mesmo que a configuração peça menos (H03). */
export const PASSWORD_ABSOLUTE_MIN = 8;
export const PASSWORD_MAX = 128;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false; // hash corrompido ou em outro formato
  }
}

/**
 * Hash fixo usado quando o usuário não existe, para que a resposta demore o mesmo tempo
 * (não revela quais e-mails estão cadastrados).
 */
let dummyHash: Promise<string> | undefined;
export function verifyAgainstDummy(password: string): Promise<boolean> {
  dummyHash ??= hashPassword('osiris-dummy-password-for-timing');
  return dummyHash.then((h) => verifyPassword(h, password)).then(() => false);
}

/** Retorna a mensagem de erro da política ou null se a senha é aceita. */
export function checkPasswordPolicy(password: string, minLength: number): string | null {
  const min = Math.max(minLength, PASSWORD_ABSOLUTE_MIN);
  if (password.length < min) return `A senha precisa ter pelo menos ${min} caracteres.`;
  if (password.length > PASSWORD_MAX)
    return `A senha pode ter no máximo ${PASSWORD_MAX} caracteres.`;
  if (password.trim().length === 0) return 'A senha não pode ser só espaços.';
  return null;
}
