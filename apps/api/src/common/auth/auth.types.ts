import type { Role, UserStatus } from '../../generated/prisma/client';

export interface AuthUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  status: UserStatus;
  clientId: string | null;
  allClients: boolean;
  mfaEnabled: boolean;
  mfaRequired: boolean;
  /** Presente quando a requisição veio de um token de API (H21), não de uma pessoa. */
  apiToken?: { id: string; scopes: readonly string[]; clientIds: readonly string[] | 'all' };
}

export interface AuthSession {
  id: string;
  mfaPending: boolean;
}

export interface AuthContext {
  user: AuthUser;
  session: AuthSession;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}
