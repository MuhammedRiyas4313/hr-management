import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { EmployeeAccountController } from './employee-account.controller';
import { EmployeeAccountService } from './employee-account.service';
import { EmployeeCodeService } from './employee-code.service';
import { EmployeeScopeService } from './employee-scope.helper';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { MeController } from './me.controller';

@Module({
  imports: [UsersModule],
  controllers: [EmployeesController, EmployeeAccountController, MeController],
  providers: [EmployeesService, EmployeeAccountService, EmployeeCodeService, EmployeeScopeService],
  exports: [EmployeesService, EmployeeScopeService],
})
export class EmployeesModule {}
