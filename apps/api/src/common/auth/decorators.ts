import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from './auth.types';

export const IS_PUBLIC = 'osiris:public';
export const ALLOW_MFA_PENDING = 'osiris:allowMfaPending';
export const ALLOW_MFA_SETUP = 'osiris:allowMfaSetup';

/** Rota sem login (health, login, recuperação de senha...). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Rota aceita sessão que ainda aguarda o código MFA (verificar código, sair). */
export const AllowMfaPending = () => SetMetadata(ALLOW_MFA_PENDING, true);

/** Rota aceita usuário obrigado a configurar o MFA que ainda não configurou (H04). */
export const AllowMfaSetup = () => SetMetadata(ALLOW_MFA_SETUP, true);

/** Usuário e sessão autenticados da requisição. */
export const CurrentAuth = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest<Request & { auth?: AuthContext }>();
  return request.auth;
});
