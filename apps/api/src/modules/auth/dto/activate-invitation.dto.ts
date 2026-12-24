import { IsString, Matches, MinLength } from 'class-validator';

export class ActivateInvitationDto {
  @IsString()
  @MinLength(32)
  token!: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @Matches(/^(?=.*[A-Za-z])(?=.*[\d@$!%*#?&^_-]).{8,}$/, {
    message: 'Password must contain at least one letter and one number or special character',
  })
  password!: string;
}
