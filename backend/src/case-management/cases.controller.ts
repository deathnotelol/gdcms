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
import { AssignCaseDto } from './dto/assign-case.dto/assign-case.dto';
import { CaseAssignmentHistoryQueryDto } from './dto/case-assignment-history-query.dto/case-assignment-history-query.dto';
import { CaseDueDateHistoryQueryDto } from './dto/case-due-date-history-query.dto/case-due-date-history-query.dto';
import { CaseFileQueryDto } from './dto/case-file-query.dto/case-file-query.dto';
import { CaseQueryDto } from './dto/case-query.dto/case-query.dto';
import { CaseStatusHistoryQueryDto } from './dto/case-status-history-query.dto/case-status-history-query.dto';
import { ChangeCaseStatusDto } from './dto/change-case-status.dto/change-case-status.dto';
import { CreateCaseCancellationRequestDto, ReviewCaseCancellationRequestDto } from './dto/case-cancellation-request.dto';
import { CreateCaseDto } from './dto/create-case.dto/create-case.dto';
import { UnassignCaseDto } from './dto/unassign-case.dto/unassign-case.dto';
import { UpdateCaseDto } from './dto/update-case.dto/update-case.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest extends Request {
  user: CaseManagementActor & {
    username: string;
    roleId: number;
  };
}

@Controller('cases')
@UseGuards(JwtAuthGuard)
export class CasesController {
  constructor(private readonly caseManagementService: CaseManagementService) {}

  // POST /api/cases
  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateCaseDto) {
    return this.caseManagementService.create(
      {
        title: dto.title,
        description: dto.description,
        caseTypeId: dto.case_type_id,
        departmentId: dto.department_id,
        sectionId: dto.section_id,
        assigneeId: dto.assignee_id,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // GET /api/cases
  @Get()
  findAll(@Req() req: AuthenticatedRequest, @Query() query: CaseQueryDto) {
    return this.caseManagementService.findAll(req.user, query);
  }

  // GET /api/cases/:id/history
  @Get(':id/history')
  findStatusHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: CaseStatusHistoryQueryDto,
  ) {
    return this.caseManagementService.findStatusHistory(req.user, id, query);
  }

  // GET /api/cases/:id/assignments
  @Get(':id/assignments')
  findAssignmentHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: CaseAssignmentHistoryQueryDto,
  ) {
    return this.caseManagementService.findAssignmentHistory(
      req.user,
      id,
      query,
    );
  }

  // GET /api/cases/:id/due-date-history
  @Get(':id/due-date-history')
  findDueDateHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: CaseDueDateHistoryQueryDto,
  ) {
    return this.caseManagementService.findDueDateHistory(req.user, id, query);
  }

  // GET /api/cases/:id/files
  @Get(':id/files')
  findFilesByCase(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: CaseFileQueryDto,
  ) {
    return this.caseManagementService.findFilesByCase(req.user, id, query);
  }

  // GET /api/cases/cancellation-requests (Officer's pending Section requests)
  @Get('cancellation-requests')
  listCancellationRequests(@Req() req: AuthenticatedRequest) {
    return this.caseManagementService.listCancellationRequests(req.user);
  }

  // GET /api/cases/:id
  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.caseManagementService.findOne(req.user, id);
  }

  // PATCH /api/cases/:id
  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCaseDto,
  ) {
    return this.caseManagementService.update(
      id,
      {
        title: dto.title,
        description: dto.description,
        caseTypeId: dto.case_type_id,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // PATCH /api/cases/:id/assign
  @Patch(':id/assign')
  assign(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignCaseDto,
  ) {
    return this.caseManagementService.assign(
      {
        caseId: id,
        assigneeId: dto.assignee_id,
        departmentId: dto.department_id,
        sectionId: dto.section_id,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // PATCH /api/cases/:id/unassign
  @Patch(':id/unassign')
  unassign(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UnassignCaseDto,
  ) {
    return this.caseManagementService.unassign(
      {
        caseId: id,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // POST /api/cases/:id/cancellation-requests
  @Post(':id/cancellation-requests')
  createCancellationRequest(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: CreateCaseCancellationRequestDto,
  ) {
    return this.caseManagementService.createCancellationRequest(id, body.reason, req.user);
  }

  // PATCH /api/cases/cancellation-requests/:requestId
  @Patch('cancellation-requests/:requestId')
  reviewCancellationRequest(
    @Req() req: AuthenticatedRequest,
    @Param('requestId', ParseIntPipe) requestId: number,
    @Body() body: ReviewCaseCancellationRequestDto,
  ) {
    return this.caseManagementService.reviewCancellationRequest(
      requestId, body.decision, body.reason, req.user,
    );
  }

  // PATCH /api/cases/:id/status
  @Patch(':id/status')
  changeStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeCaseStatusDto,
  ) {
    return this.caseManagementService.changeStatus(
      {
        caseId: id,
        status: dto.status,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }
}
