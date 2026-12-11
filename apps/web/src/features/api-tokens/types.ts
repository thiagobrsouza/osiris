export const API_TOKEN_SCOPES = ['read', 'tickets:write'] as const;
export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number];

export interface ApiTokenView {
  id: string;
  name: string;
  prefix: string;
  scopes: ApiTokenScope[];
  allClients: boolean;
  clients: Array<{ id: string; name: string }>;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
}
