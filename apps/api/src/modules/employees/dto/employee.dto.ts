import {
  EmploymentStatus,
  EmploymentType,
  Gender,
  MaritalStatus,
} from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ListEmployeesQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number = 20;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsString() branchId?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() designationId?: string;
  @IsOptional() @IsEnum(EmploymentStatus) employmentStatus?: EmploymentStatus;
  @IsOptional() @IsEnum(EmploymentType) employmentType?: EmploymentType;
  @IsOptional() @IsUUID() reportingManagerId?: string;
  @IsOptional() @IsDateString() joiningDateFrom?: string;
  @IsOptional() @IsDateString() joiningDateTo?: string;
  @IsOptional() @IsString() sortBy?: 'employeeCode' | 'displayName' | 'joiningDate' | 'createdAt';
  @IsOptional() @IsString() sortOrder?: 'asc' | 'desc';
}

export class CreateEmployeeAccessConfigDto {
  @IsOptional() @IsBoolean() provisionAccount?: boolean;
  @IsOptional() @IsString() roleCode?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) additionalPermissionCodes?: string[];
}

export class CreateEmployeeDto {
  @IsString() @MinLength(1) firstName!: string;
  @IsOptional() @IsString() middleName?: string;
  @IsString() @MinLength(1) lastName!: string;
  @IsOptional() @IsString() displayName?: string;

  @IsOptional() @IsDateString() dateOfBirth?: string;
  @IsOptional() @IsEnum(Gender) gender?: Gender;
  @IsOptional() @IsEnum(MaritalStatus) maritalStatus?: MaritalStatus;
  @IsOptional() @IsEmail() personalEmail?: string;
  @IsOptional() @IsEmail() officialEmail?: string;
  @IsOptional() @IsString() mobileNumber?: string;
  @IsOptional() @IsString() alternateMobileNumber?: string;
  @IsOptional() @IsString() currentAddress?: string;
  @IsOptional() @IsString() permanentAddress?: string;
  @IsOptional() @IsString() emergencyContactName?: string;
  @IsOptional() @IsString() emergencyContactRelationship?: string;
  @IsOptional() @IsString() emergencyContactNumber?: string;
  @IsOptional() @IsString() bloodGroup?: string;

  @IsDateString() joiningDate!: string;
  @IsOptional() @IsDateString() confirmationDate?: string;
  @IsOptional() @IsDateString() probationEndDate?: string;
  @IsEnum(EmploymentType) employmentType!: EmploymentType;
  @IsOptional() @IsEnum(EmploymentStatus) employmentStatus?: EmploymentStatus;
  @IsOptional() @IsString() workLocation?: string;

  @IsString() branchId!: string;
  @IsString() departmentId!: string;
  @IsString() designationId!: string;
  @IsOptional() @IsUUID() reportingManagerId?: string;
  @IsOptional() @IsString() userId?: string;

  // Optional sensitive info
  @IsOptional() @IsString() nationalIdNumber?: string;
  @IsOptional() @IsString() taxIdNumber?: string;
  @IsOptional() @IsString() passportNumber?: string;
  @IsOptional() @IsString() bankAccountSummary?: string;
  @IsOptional() @IsString() medicalNotes?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateEmployeeAccessConfigDto)
  accessConfig?: CreateEmployeeAccessConfigDto;
}

export class UpdateEmployeeDto {
  @IsOptional() @IsString() @MinLength(1) firstName?: string;
  @IsOptional() @IsString() middleName?: string | null;
  @IsOptional() @IsString() @MinLength(1) lastName?: string;
  @IsOptional() @IsString() displayName?: string;
  @IsOptional() @IsDateString() dateOfBirth?: string | null;
  @IsOptional() @IsEnum(Gender) gender?: Gender | null;
  @IsOptional() @IsEnum(MaritalStatus) maritalStatus?: MaritalStatus | null;
  @IsOptional() @IsEmail() personalEmail?: string | null;
  @IsOptional() @IsEmail() officialEmail?: string | null;
  @IsOptional() @IsString() mobileNumber?: string | null;
  @IsOptional() @IsString() alternateMobileNumber?: string | null;
  @IsOptional() @IsString() currentAddress?: string | null;
  @IsOptional() @IsString() permanentAddress?: string | null;
  @IsOptional() @IsString() emergencyContactName?: string | null;
  @IsOptional() @IsString() emergencyContactRelationship?: string | null;
  @IsOptional() @IsString() emergencyContactNumber?: string | null;
  @IsOptional() @IsString() bloodGroup?: string | null;
  @IsOptional() @IsString() workLocation?: string | null;
}

export class UpdateEmploymentDto {
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() designationId?: string;
  @IsOptional() @IsUUID() reportingManagerId?: string | null;
  @IsOptional() @IsEnum(EmploymentType) employmentType?: EmploymentType;
  @IsOptional() @IsEnum(EmploymentStatus) employmentStatus?: EmploymentStatus;
  @IsOptional() @IsDateString() confirmationDate?: string | null;
  @IsOptional() @IsDateString() probationEndDate?: string | null;
  @IsOptional() @IsString() workLocation?: string | null;
  @IsOptional() @IsDateString() effectiveFrom?: string;
  @IsOptional() @IsString() reason?: string;
}

export class TransferEmployeeDto {
  @IsString() newBranchId!: string;
  @IsOptional() @IsString() newDepartmentId?: string;
  @IsOptional() @IsString() newDesignationId?: string;
  @IsOptional() @IsUUID() newReportingManagerId?: string | null;
  @IsDateString() effectiveFrom!: string;
  @IsString() @MinLength(3) reason!: string;
}

export class ArchiveEmployeeDto {
  @IsString() @MinLength(3) reason!: string;
  @IsOptional() @IsDateString() effectiveDate?: string;
}

export class UpdateSelfProfileDto {
  @IsOptional() @IsEmail() personalEmail?: string | null;
  @IsOptional() @IsString() mobileNumber?: string | null;
  @IsOptional() @IsString() alternateMobileNumber?: string | null;
  @IsOptional() @IsString() currentAddress?: string | null;
  @IsOptional() @IsString() permanentAddress?: string | null;
  @IsOptional() @IsString() emergencyContactName?: string | null;
  @IsOptional() @IsString() emergencyContactRelationship?: string | null;
  @IsOptional() @IsString() emergencyContactNumber?: string | null;
}

export class ChangeReportingManagerDto {
  @IsOptional()
  @IsUUID()
  newManagerId?: string | null;

  @IsDateString()
  effectiveDate!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateEmployeeAccessDto {
  @IsString()
  roleCode!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  additionalPermissionCodes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  deniedPermissionCodes?: string[];

  @IsOptional()
  @IsString()
  reason?: string;
}
