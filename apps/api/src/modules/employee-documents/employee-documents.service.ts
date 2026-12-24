import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthUserDto, PermissionCode } from '@hrms/shared';
import { DocumentVerificationStatus } from '@prisma/client';
import * as path from 'path';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StorageService } from '../../common/storage/storage.service';
import { EmployeeScopeService } from '../employees/employee-scope.helper';
import {
  UpdateDocumentMetadataDto,
  UploadDocumentDto,
  VerifyDocumentDto,
} from './dto/document.dto';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.doc', '.docx']);

@Injectable()
export class EmployeeDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly scopeService: EmployeeScopeService,
    private readonly auditService: AuditService,
  ) {}

  private toPublicDto(doc: any) {
    return {
      id: doc.id,
      employeeId: doc.employeeId,
      documentType: doc.documentType,
      documentName: doc.documentName,
      originalFileName: doc.originalFileName,
      mimeType: doc.mimeType,
      fileSize: doc.fileSize,
      issueDate: doc.issueDate,
      expiryDate: doc.expiryDate,
      uploadedAt: doc.uploadedAt,
      verificationStatus: doc.verificationStatus,
      verifiedAt: doc.verifiedAt,
      rejectionReason: doc.rejectionReason,
      isSuperseded: doc.isSuperseded,
    };
  }

  private async ensureEmployeeAccess(actor: AuthUserDto, employeeId: string) {
    const emp = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, branchId: true, departmentId: true, reportingManagerId: true },
    });
    if (!emp) throw new NotFoundException('Employee not found');
    await this.scopeService.assertCanAccessEmployee(actor, emp);
    return emp;
  }

  async listDocuments(actor: AuthUserDto, employeeId: string) {
    await this.ensureEmployeeAccess(actor, employeeId);
    const docs = await this.prisma.employeeDocument.findMany({
      where: { employeeId, isSuperseded: false },
      orderBy: { uploadedAt: 'desc' },
    });
    return docs.map((d) => this.toPublicDto(d));
  }

  async uploadDocument(
    actor: AuthUserDto,
    employeeId: string,
    file: Express.Multer.File,
    dto: UploadDocumentDto,
  ) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Unsupported file type. Allowed: PDF, PNG, JPG, WEBP, DOC, DOCX');
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('File size exceeds 10 MB limit');
    }

    const emp = await this.ensureEmployeeAccess(actor, employeeId);
    const stored = await this.storage.saveFile(file.buffer, ext);

    const doc = await this.prisma.employeeDocument.create({
      data: {
        employeeId,
        documentType: dto.documentType,
        documentName: dto.documentName.trim(),
        originalFileName: path.basename(file.originalname),
        storageKey: stored.storageKey,
        mimeType: file.mimetype,
        fileSize: stored.size,
        issueDate: dto.issueDate ? new Date(dto.issueDate) : null,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        uploadedByUserId: actor.id,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_DOCUMENT_UPLOADED',
      entityType: 'EmployeeDocument',
      entityId: doc.id,
      branchId: emp.branchId,
      afterJson: {
        employeeId,
        documentType: doc.documentType,
        documentName: doc.documentName,
        fileSize: doc.fileSize,
      },
    });

    return this.toPublicDto(doc);
  }

  async downloadDocument(actor: AuthUserDto, employeeId: string, docId: string) {
    await this.ensureEmployeeAccess(actor, employeeId);
    const isSelf = actor.employeeId === employeeId;
    if (
      !isSelf &&
      !actor.permissions.includes(PermissionCode.EMPLOYEE_MANAGE_DOCUMENTS) &&
      !actor.permissions.includes(PermissionCode.EMPLOYEE_VERIFY_DOCUMENTS)
    ) {
      throw new ForbiddenException('Insufficient permissions to download employee documents');
    }

    const doc = await this.prisma.employeeDocument.findFirst({
      where: { id: docId, employeeId },
    });
    if (!doc) throw new NotFoundException('Document not found');

    const stream = this.storage.getReadStream(doc.storageKey);
    return {
      stream,
      mimeType: doc.mimeType,
      originalFileName: doc.originalFileName,
    };
  }

  async updateMetadata(
    actor: AuthUserDto,
    employeeId: string,
    docId: string,
    dto: UpdateDocumentMetadataDto,
  ) {
    const emp = await this.ensureEmployeeAccess(actor, employeeId);
    const existing = await this.prisma.employeeDocument.findFirst({
      where: { id: docId, employeeId },
    });
    if (!existing) throw new NotFoundException('Document not found');

    const updated = await this.prisma.employeeDocument.update({
      where: { id: docId },
      data: {
        documentName: dto.documentName?.trim() ?? existing.documentName,
        issueDate:
          dto.issueDate !== undefined
            ? dto.issueDate
              ? new Date(dto.issueDate)
              : null
            : existing.issueDate,
        expiryDate:
          dto.expiryDate !== undefined
            ? dto.expiryDate
              ? new Date(dto.expiryDate)
              : null
            : existing.expiryDate,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_DOCUMENT_UPDATED',
      entityType: 'EmployeeDocument',
      entityId: docId,
      branchId: emp.branchId,
      afterJson: dto,
    });

    return this.toPublicDto(updated);
  }

  async verifyDocument(
    actor: AuthUserDto,
    employeeId: string,
    docId: string,
    dto: VerifyDocumentDto,
  ) {
    const emp = await this.ensureEmployeeAccess(actor, employeeId);
    const existing = await this.prisma.employeeDocument.findFirst({
      where: { id: docId, employeeId },
    });
    if (!existing) throw new NotFoundException('Document not found');

    if (
      dto.verificationStatus === DocumentVerificationStatus.REJECTED &&
      !dto.rejectionReason?.trim()
    ) {
      throw new BadRequestException('rejectionReason is required when rejecting a document');
    }

    const updated = await this.prisma.employeeDocument.update({
      where: { id: docId },
      data: {
        verificationStatus: dto.verificationStatus,
        verifiedByUserId: actor.id,
        verifiedAt: new Date(),
        rejectionReason:
          dto.verificationStatus === DocumentVerificationStatus.REJECTED
            ? dto.rejectionReason?.trim() || null
            : null,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_DOCUMENT_VERIFIED',
      entityType: 'EmployeeDocument',
      entityId: docId,
      branchId: emp.branchId,
      beforeJson: { verificationStatus: existing.verificationStatus },
      afterJson: { verificationStatus: updated.verificationStatus, rejectionReason: updated.rejectionReason },
    });

    return this.toPublicDto(updated);
  }

  async supersedeDocument(actor: AuthUserDto, employeeId: string, docId: string) {
    const emp = await this.ensureEmployeeAccess(actor, employeeId);
    const existing = await this.prisma.employeeDocument.findFirst({
      where: { id: docId, employeeId },
    });
    if (!existing) throw new NotFoundException('Document not found');

    await this.prisma.employeeDocument.update({
      where: { id: docId },
      data: { isSuperseded: true },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_DOCUMENT_SUPERSEDED',
      entityType: 'EmployeeDocument',
      entityId: docId,
      branchId: emp.branchId,
      beforeJson: { isSuperseded: false },
      afterJson: { isSuperseded: true },
    });

    return { success: true };
  }
}
