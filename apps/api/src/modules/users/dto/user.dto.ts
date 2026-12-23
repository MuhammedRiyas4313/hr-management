import { IsArray, IsBoolean, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString()
  primaryBranchId?: string;

  @IsArray()
  @IsString({ each: true })
  roleCodes!: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  branchScopeIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  departmentScopeIds?: string[];

  @IsOptional()
  @IsBoolean()
  mustChangePassword?: boolean;
}

export class UpdateUserAccessDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  primaryBranchId?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roleCodes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  branchScopeIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  departmentScopeIds?: string[];
}
