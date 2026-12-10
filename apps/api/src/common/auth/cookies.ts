import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../../config/env';
import { hmacSha256 } from '../security/crypto';

export const SESSION_COOKIE = 'osiris_session';
export const CSRF_COOKIE = 'osiris_csrf';
export const CSRF_HEADER = 'x-csrf-token';

function baseOptions(config: AppConfig): CookieOptions {
  return {
    path: '/',
    sameSite: 'lax',
    secure: config.APP_URL.startsWith('https://'),
  };
}

/** Token CSRF de duplo envio: derivado da sessão, conferido no cabeçalho X-CSRF-Token. */
export function csrfTokenFor(sessionToken: string, config: AppConfig): string {
  return hmacSha256(`csrf:${sessionToken}`, config.SESSION_SECRET);
}

export function setSessionCookies(res: Response, sessionToken: string, config: AppConfig): void {
  const options = baseOptions(config);
  res.cookie(SESSION_COOKIE, sessionToken, { ...options, httpOnly: true });
  // Legível pelo JavaScript do próprio site, que o devolve no cabeçalho.
  res.cookie(CSRF_COOKIE, csrfTokenFor(sessionToken, config), { ...options, httpOnly: false });
}

export function clearSessionCookies(res: Response, config: AppConfig): void {
  const options = baseOptions(config);
  res.clearCookie(SESSION_COOKIE, { ...options, httpOnly: true });
  res.clearCookie(CSRF_COOKIE, { ...options, httpOnly: false });
}
