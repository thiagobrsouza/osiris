import { SetMetadata } from '@nestjs/common';

/** Escopos de token de API (ADR-008). */
export const API_TOKEN_SCOPES = ['read', 'tickets:write'] as const;
export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number];

export const TOKEN_SCOPE = 'osiris:tokenScope';

/**
 * Libera a rota para tokens de API com o escopo indicado (H21). Rotas sem esta marcação
 * recusam tokens (403). `read` vale só para leitura (GET); na classe, libera os GET dela.
 */
export const TokenScope = (scope: ApiTokenScope) => SetMetadata(TOKEN_SCOPE, scope);

export const API_TOKEN_PREFIX = 'osr_';
