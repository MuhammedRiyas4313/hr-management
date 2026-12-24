import { Module } from '@nestjs/common';
import { AccessController } from './access.controller';
import { AccessDelegationService } from './access-delegation.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  controllers: [UsersController, AccessController],
  providers: [UsersService, AccessDelegationService],
  exports: [UsersService, AccessDelegationService],
})
export class UsersModule {}
