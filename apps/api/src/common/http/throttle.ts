/** Limites de requisições por IP (ADR-006). Valores no .env (RATE_LIMIT_PER_MINUTE, AUTH_RATE_LIMIT_PER_MINUTE). */
export const THROTTLE_TTL_MS = 60_000;

/** Limite reforçado nas rotas de /auth (login, MFA, recuperação). Lido do ambiente já validado. */
export const AUTH_THROTTLE = {
  default: {
    ttl: THROTTLE_TTL_MS,
    limit: () => Number(process.env.AUTH_RATE_LIMIT_PER_MINUTE ?? 10),
  },
};
