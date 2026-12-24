import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { AuthUserDto, PermissionCode } from '@hrms/shared';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { BranchScopeGuard } from '../../common/guards/branch-scope.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  UpdateDocumentMetadataDto,
  UploadDocumentDto,
  VerifyDocumentDto,
} from './dto/document.dto';
import { EmployeeDocumentsService } from './employee-documents.service';

@ApiTags('Employee Documents')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard, BranchScopeGuard)
export class EmployeeDocumentsController {
  constructor(private readonly documentsService: EmployeeDocumentsService) {}

  @Get('employees/:employeeId/documents')
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW)
  listDocuments(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.documentsService.listDocuments(user, employeeId);
  }

  @Post('employees/:employeeId/documents')
  @RequirePermissions(PermissionCode.EMPLOYEE_MANAGE_DOCUMENTS)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  uploadDocument(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDocumentDto,
  ) {
    return this.documentsService.uploadDocument(user, employeeId, file, dto);
  }

  @Get('employees/:employeeId/documents/:docId/download')
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW)
  async downloadDocument(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Res() res: Response,
  ) {
    const file = await this.documentsService.downloadDocument(user, employeeId, docId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(file.originalFileName)}"`,
    );
    file.stream.pipe(res);
  }

  @Patch('employees/:employeeId/documents/:docId')
  @RequirePermissions(PermissionCode.EMPLOYEE_MANAGE_DOCUMENTS)
  updateMetadata(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: UpdateDocumentMetadataDto,
  ) {
    return this.documentsService.updateMetadata(user, employeeId, docId, dto);
  }

  @Post('employees/:employeeId/documents/:docId/verify')
  @RequirePermissions(PermissionCode.EMPLOYEE_VERIFY_DOCUMENTS)
  verifyDocument(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: VerifyDocumentDto,
  ) {
    return this.documentsService.verifyDocument(user, employeeId, docId, dto);
  }

  @Delete('employees/:employeeId/documents/:docId')
  @RequirePermissions(PermissionCode.EMPLOYEE_MANAGE_DOCUMENTS)
  supersedeDocument(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('docId', ParseUUIDPipe) docId: string,
  ) {
    return this.documentsService.supersedeDocument(user, employeeId, docId);
  }

  // Self-service document endpoints
  @Get('me/documents')
  @RequirePermissions(PermissionCode.EMPLOYEE_SELF_VIEW)
  listMyDocuments(@CurrentUser() user: AuthUserDto) {
    if (!user.employeeId) throw new NotFoundException('No employee profile linked to your account');
    return this.documentsService.listDocuments(user, user.employeeId);
  }

  @Post('me/documents')
  @RequirePermissions(PermissionCode.EMPLOYEE_SELF_UPDATE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  uploadMyDocument(
    @CurrentUser() user: AuthUserDto,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDocumentDto,
  ) {
    if (!user.employeeId) throw new NotFoundException('No employee profile linked to your account');
    return this.documentsService.uploadDocument(user, user.employeeId, file, dto);
  }

  @Get('me/documents/:docId/download')
  @RequirePermissions(PermissionCode.EMPLOYEE_SELF_VIEW)
  async downloadMyDocument(
    @CurrentUser() user: AuthUserDto,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Res() res: Response,
  ) {
    if (!user.employeeId) throw new NotFoundException('No employee profile linked to your account');
    const file = await this.documentsService.downloadDocument(user, user.employeeId, docId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(file.originalFileName)}"`,
    );
    file.stream.pipe(res);
  }
}
