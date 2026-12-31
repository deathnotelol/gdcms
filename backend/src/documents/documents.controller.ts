import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request as ExpressRequest, Response } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Step6Actor } from '../document-access/document-access.service';
import { CrossSectionDocumentAccessService } from '../document-access/cross-section-document-access.service';
import { FortigateNetworkMetadataService } from './fortigate-network-metadata.service';
import { UploadedDocumentFile } from '../storage/document-file-validation';
import { loadDocumentStorageConfig } from '../storage/document-storage.config';

import {
  DocumentFilePayload,
  DocumentsService,
} from './documents.service';
import { ChangeDocumentStatusDto } from './dto/change-document-status.dto/change-document-status.dto';
import { DocumentFileQueryDto } from './dto/document-file-query.dto/document-file-query.dto';
import { DocumentQueryDto } from './dto/document-query.dto/document-query.dto';
import { DocumentVersionQueryDto } from './dto/document-version-query.dto/document-version-query.dto';
import { RenameDocumentDto } from './dto/rename-document.dto/rename-document.dto';
import { UploadDocumentDto } from './dto/upload-document.dto/upload-document.dto';
import { UploadDocumentVersionDto } from './dto/upload-document-version.dto/upload-document-version.dto';
import { UpdateDocumentDto } from './dto/update-document.dto/update-document.dto';
import { UpdateDocumentOcrDto } from './dto/update-document-ocr.dto/update-document-ocr.dto';

interface AuthenticatedRequest extends ExpressRequest {
  user: Step6Actor & {
    username: string;
    roleId: number;
  };
}

// multer ships with @nestjs/platform-express; no extra runtime dependency is
// introduced. Files stay in memory only long enough to validate and persist.
const multer = require('multer');
const FILE_UPLOAD_OPTIONS = {
  storage: multer.memoryStorage(),
  limits: {
    files: 1,
    fileSize: loadDocumentStorageConfig().maxFileBytes,
  },
};

@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly fortigateMetadata: FortigateNetworkMetadataService,
    private readonly crossSectionAccess: CrossSectionDocumentAccessService,
  ) {}

  // Cross-Section access requests: one Document per request.
  @Get('access-requests')
  listCrossSectionAccessRequests(
    @Req() req: AuthenticatedRequest,
    @Query('document_id') documentId?: string,
  ) {
    return this.crossSectionAccess.listMine(req.user, documentId === undefined ? undefined : Number(documentId));
  }

  @Post(':id/access-requests')
  requestCrossSectionAccess(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reason: string },
  ) {
    return this.crossSectionAccess.requestAccess(req.user, id, body?.reason);
  }

  @Patch('access-requests/:id/approve')
  @UseGuards(RolesGuard)
  @Roles('officer')
  approveCrossSectionAccess(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { duration_days: number; reason: string },
  ) {
    return this.crossSectionAccess.approve(req.user, id, Number(body?.duration_days), body?.reason);
  }

  @Patch('access-requests/:id/reject')
  @UseGuards(RolesGuard)
  @Roles('officer')
  rejectCrossSectionAccess(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reason: string },
  ) {
    return this.crossSectionAccess.reject(req.user, id, body?.reason);
  }

  @Patch('access-requests/:id/renew')
  renewCrossSectionAccess(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reason: string },
  ) {
    return this.crossSectionAccess.renew(req.user, id, body?.reason);
  }

  @Patch('access-requests/:id/revoke')
  @UseGuards(RolesGuard)
  @Roles('officer')
  revokeCrossSectionAccess(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reason: string },
  ) {
    return this.crossSectionAccess.revoke(req.user, id, body?.reason);
  }

  // GET /api/documents/network-overview — system-administrator dashboard only
  @Get('network-overview')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  getNetworkOverview() {
    return this.fortigateMetadata.getDashboardOverview();
  }

  // POST /api/documents/upload — multipart field: file
  @Post('upload')
  @UseInterceptors(FileInterceptor('file', FILE_UPLOAD_OPTIONS))
  uploadDocument(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Body() dto: UploadDocumentDto,
  ) {
    return this.documentsService.uploadDocument(
      file,
      {
        title: dto.title,
        description: dto.description,
        classification: dto.classification,
        incomingLetterId: dto.incoming_letter_id,
        caseId: dto.case_id,
        caseFileId: dto.case_file_id,
        departmentId: dto.department_id,
        sectionId: dto.section_id,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // GET /api/documents
  @Get()
  findAll(@Req() req: AuthenticatedRequest, @Query() query: DocumentQueryDto) {
    return this.documentsService.findAll(req.user, query);
  }

  // GET /api/documents/:id/versions
  @Get(':id/versions')
  findVersions(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: DocumentVersionQueryDto,
  ) {
    return this.documentsService.findVersions(req.user, id, query);
  }

  // GET /api/documents/:id/file — authenticated attachment download
  @Get(':id/file')
  async downloadFile(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: DocumentFileQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const payload = await this.documentsService.accessFile(
      req.user,
      id,
      null,
      query.reason,
      'download',
      { ipAddress: req.ip ?? req.socket.remoteAddress ?? null, userAgent: req.get('user-agent') ?? null },
    );
    this.sendFile(res, payload);
  }

  // GET /api/documents/:id/preview — authenticated inline preview when supported
  @Get(':id/preview')
  async previewFile(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: DocumentFileQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const payload = await this.documentsService.accessFile(
      req.user,
      id,
      null,
      query.reason,
      'preview',
      { ipAddress: req.ip ?? req.socket.remoteAddress ?? null, userAgent: req.get('user-agent') ?? null },
    );
    this.sendFile(res, payload);
  }

  // GET /api/documents/:id/versions/:versionId/file
  @Get(':id/versions/:versionId/file')
  async downloadVersionFile(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Param('versionId', ParseIntPipe) versionId: number,
    @Query() query: DocumentFileQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const payload = await this.documentsService.accessFile(
      req.user,
      id,
      versionId,
      query.reason,
      'download',
      { ipAddress: req.ip ?? req.socket.remoteAddress ?? null, userAgent: req.get('user-agent') ?? null },
    );
    this.sendFile(res, payload);
  }

  // GET /api/documents/:id/versions/:versionId/preview
  @Get(':id/versions/:versionId/preview')
  async previewVersionFile(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Param('versionId', ParseIntPipe) versionId: number,
    @Query() query: DocumentFileQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const payload = await this.documentsService.accessFile(
      req.user,
      id,
      versionId,
      query.reason,
      'preview',
      { ipAddress: req.ip ?? req.socket.remoteAddress ?? null, userAgent: req.get('user-agent') ?? null },
    );
    this.sendFile(res, payload);
  }

  // GET /api/documents/:id
  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.documentsService.findOne(req.user, id);
  }

  // POST /api/documents/:id/versions/upload — multipart field: file
  @Post(':id/versions/upload')
  @UseInterceptors(FileInterceptor('file', FILE_UPLOAD_OPTIONS))
  uploadVersion(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Body() dto: UploadDocumentVersionDto,
  ) {
    return this.documentsService.uploadVersion(
      file,
      {
        documentId: id,
        classification: dto.classification,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // PATCH /api/documents/:id/versions/:versionId/ocr
  @Patch(':id/versions/:versionId/ocr')
  updateOcr(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Param('versionId', ParseIntPipe) versionId: number,
    @Body() dto: UpdateDocumentOcrDto,
  ) {
    return this.documentsService.updateOcr(
      {
        documentId: id,
        versionId,
        ocrStatus: dto.ocr_status,
        ocrExtractedText: dto.ocr_extracted_text,
        ocrCompletedAt: dto.ocr_completed_at,
        ocrError: dto.ocr_error,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // PATCH /api/documents/:id/rename — title only; version filenames stay immutable
  @Patch(':id/rename')
  rename(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RenameDocumentDto,
  ) {
    return this.documentsService.rename(
      {
        documentId: id,
        title: dto.title,
        reason: dto.reason,
      },
      req.user,
    );
  }

  // PATCH /api/documents/:id
  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.documentsService.update(
      {
        documentId: id,
        title: dto.title,
        description: dto.description,
        classification: dto.classification,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // PATCH /api/documents/:id/status
  @Patch(':id/status')
  changeStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeDocumentStatusDto,
  ) {
    return this.documentsService.changeStatus(
      {
        documentId: id,
        status: dto.status,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  private sendFile(res: Response, payload: DocumentFilePayload): void {
    const encodedName = encodeURIComponent(
      (payload.originalFilename || payload.filename)
        .replace(/[\r\n]+/g, ' ')
        .slice(0, 255),
    );

    res.status(200);
    res.setHeader('Content-Type', payload.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${payload.contentDisposition}; filename*=UTF-8''${encodedName}`,
    );
    res.setHeader('Content-Length', String(payload.buffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(payload.buffer);
  }
}
