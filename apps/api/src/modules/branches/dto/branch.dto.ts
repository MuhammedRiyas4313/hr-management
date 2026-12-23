import { WeekDay } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
} from 'class-validator';

export class CreateBranchDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsOptional() @IsString() addressLine1?: string;
  @IsOptional() @IsString() addressLine2?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() postalCode?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() timezone?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(WeekDay, { each: true })
  workingDays?: WeekDay[];

  @IsOptional() @IsString() managerUserId?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateBranchDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() addressLine1?: string;
  @IsOptional() @IsString() addressLine2?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() postalCode?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() timezone?: string;

  @IsOptional()
  @IsArray()
  @IsEnum(WeekDay, { each: true })
  workingDays?: WeekDay[];

  @IsOptional() @IsString() managerUserId?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateDepartmentDto {
  @IsString() code!: string;
  @IsString() name!: string;
  @IsOptional() @IsString() description?: string;
}

export class AssignBranchDepartmentDto {
  @IsString() departmentId!: string;
}

export class CreateDesignationDto {
  @IsString() code!: string;
  @IsString() title!: string;
  @IsOptional() @IsInt() @Min(1) level?: number;
}

export class CreateShiftDto {
  @IsString() code!: string;
  @IsString() name!: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime must be HH:mm' })
  startTime!: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'endTime must be HH:mm' })
  endTime!: string;

  @IsOptional() @IsInt() @Min(0) breakMinutes?: number;
  @IsOptional() @IsInt() @Min(0) graceLateMinutes?: number;
  @IsOptional() @IsInt() @Min(0) graceEarlyMinutes?: number;
  @IsOptional() @IsBoolean() isOvernight?: boolean;
  @IsOptional() @IsBoolean() isRotational?: boolean;
}

export class CreateBranchHolidayDto {
  @IsString() name!: string;
  @IsDateString() holidayDate!: string;
  @IsOptional() @IsBoolean() isOptional?: boolean;
  @IsOptional() @IsString() description?: string;
}
