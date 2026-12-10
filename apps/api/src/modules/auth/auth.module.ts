import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { InviteService } from './invite.service';
import { MeController } from './me.controller';
import { MeService } from './me.service';
import { MfaService } from './mfa.service';
import { PasswordResetService } from './password-reset.service';
import { SessionService } from './session.service';

@Module({
  controllers: [AuthController, MeController],
  providers: [
    AuthService,
    SessionService,
    PasswordResetService,
    MfaService,
    MeService,
    InviteService,
  ],
  exports: [AuthService, SessionService, MfaService, InviteService],
})
export class AuthModule {}
