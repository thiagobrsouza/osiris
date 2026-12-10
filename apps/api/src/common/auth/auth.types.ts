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
