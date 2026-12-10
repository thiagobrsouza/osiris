import { Global, Module } from '@nestjs/common';
import { ClientScopeService } from './client-scope';

@Global()
@Module({ providers: [ClientScopeService], exports: [ClientScopeService] })
export class AuthCommonModule {}
