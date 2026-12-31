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
  UseGuards,
} from '@nestjs/common';

import {
  CaseManagementActor,
  CaseManagementService,
} from './case-management.service';
import { CaseFileDueDateHistoryQueryDto } from './dto/case-file-due-date-history-query.dto/case-file-due-date-history-query.dto';
import { CaseFileHistoryQueryDto } from './dto/case-file-history-query.dto/case-file-history-query.dto';
import { CaseFileQueryDto } from './dto/case-file-query.dto/case-file-query.dto';
import { ChangeCaseFileStatusDto } from './dto/change-case-file-status.dto/change-case-file-status.dto';
import { CreateCaseFileDto } from './dto/create-case-file.dto/create-case-file.dto';
import { UpdateCaseFileDto } from './dto/update-case-file.dto/update-case-file.dto';
import { TransferCaseFileDto } from './dto/transfer-case-file.dto/transfer-case-file.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest extends Request {
  user: CaseManagementActor & {
    username: string;
    roleId: number;
  };
}

@Controller('case-files')
@UseGuards(JwtAuthGuard)
export class CaseFilesController {
  constructor(private readonly caseManagementService: CaseManagementService) {}

  // POST /api/case-files
  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateCaseFileDto) {
    return this.caseManagementService.createCaseFile(
      {
        caseId: dto.case_id,
        fileReference: dto.file_reference,
        fileName: dto.file_name,
        description: dto.description,
        priority: dto.priority,
        status: dto.status,
        dueDate: dto.due_date,
        dueDateNotes: dto.due_date_notes,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // GET /api/case-files
  @Get()
  findAll(@Req() req: AuthenticatedRequest, @Query() query: CaseFileQueryDto) {
    return this.caseManagementService.findFiles(req.user, query);
  }

  // GET /api/case-files/:id/ownership-history
  @Get(':id/ownership-history')
  findOwnershipHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.caseManagementService.findFileOwnershipHistory(req.user, id);
  }

  // GET /api/case-files/:id/due-date-history
  @Get(':id/due-date-history')
  findDueDateHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: CaseFileDueDateHistoryQueryDto,
  ) {
    return this.caseManagementService.findFileDueDateHistory(
      req.user,
      id,
      query,
    );
  }

  // GET /api/case-files/:id/history
  @Get(':id/history')
  findStatusHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: CaseFileHistoryQueryDto,
  ) {
    return this.caseManagementService.findFileStatusHistory(
      req.user,
      id,
      query,
    );
  }

  // GET /api/case-files/:id
  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.caseManagementService.findFile(req.user, id);
  }

  // PATCH /api/case-files/:id
  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCaseFileDto,
  ) {
    return this.caseManagementService.updateCaseFile(
      {
        caseFileId: id,
        fileName: dto.file_name,
        description: dto.description,
        priority: dto.priority,
        dueDate: dto.due_date,
        dueDateNotes: dto.due_date_notes,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // GET /api/case-files/:id/transfer-targets
  @Get(':id/transfer-targets')
  findTransferTargets(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.caseManagementService.findCaseFileTransferTargets(id, req.user);
  }

  // POST /api/case-files/:id/transfer
  @Post(':id/transfer')
  transferOwnership(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TransferCaseFileDto,
  ) {
    return this.caseManagementService.transferCaseFileOwnership(
      id,
      dto.to_section_id,
      dto.reason,
      req.user,
    );
  }

  // PATCH /api/case-files/:id/status
  @Patch(':id/status')
  changeStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeCaseFileStatusDto,
  ) {
    return this.caseManagementService.changeCaseFileStatus(
      {
        caseFileId: id,
        status: dto.status,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }
}
