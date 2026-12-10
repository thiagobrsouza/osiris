import { Module } from '@nestjs/common';
import { InviteService } from './invite.service';
import { UsersController } from './users.controller';

@Module({
  controllers: [UsersController],
  providers: [InviteService],
  exports: [InviteService],
})
export class UsersModule {}
