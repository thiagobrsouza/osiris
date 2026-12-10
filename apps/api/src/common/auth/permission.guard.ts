import {
  ForbiddenException,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { can, type Permission } from './permissions';

export const REQUIRED_PERMISSIONS = 'osiris:permissions';

/** Exige todas as permissões listadas (403 caso contrário). */
export const RequirePermission = (...permissions: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

/** Guard global, depois do SessionGuard: aplica a matriz de permissões. */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(
      REQUIRED_PERMISSIONS,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;
    const { auth } = context.switchToHttp().getRequest<Request>();
    if (auth && required.every((permission) => can(auth.user.role, permission))) return true;
    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'Você não tem permissão para esta ação.',
    });
  }
}
