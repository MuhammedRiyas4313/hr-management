import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees/employees.module';
import { EmployeeOnboardingController } from './employee-onboarding.controller';
import { EmployeeOnboardingService } from './employee-onboarding.service';

@Module({
  imports: [EmployeesModule],
  controllers: [EmployeeOnboardingController],
  providers: [EmployeeOnboardingService],
})
export class EmployeeOnboardingModule {}
