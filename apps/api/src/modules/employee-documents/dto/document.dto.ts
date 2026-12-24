import { DocumentType, DocumentVerificationStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class UploadDocumentDto {
  @IsEnum(DocumentType)
  documentType!: DocumentType;

  @IsString()
  @MinLength(2)
  documentName!: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;
}

export class UpdateDocumentMetadataDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  documentName?: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string | null;

  @IsOptional()
  @IsDateString()
  expiryDate?: string | null;
}

export class VerifyDocumentDto {
  @IsEnum(DocumentVerificationStatus)
  verificationStatus!: DocumentVerificationStatus;

  @IsOptional()
  @IsString()
  rejectionReason?: string;
}
