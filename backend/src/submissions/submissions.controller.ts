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

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Step6Actor } from '../document-access/document-access.service';

import { SubmissionsService } from './submissions.service';
import { CreateSubmissionDto } from './dto/create-submission.dto/create-submission.dto';
import { ResubmitSubmissionDto } from './dto/resubmit-submission.dto/resubmit-submission.dto';
import { RouteSubmissionDto } from './dto/route-submission.dto/route-submission.dto';
import { SubmissionDecisionDto } from './dto/submission-decision.dto/submission-decision.dto';
import { SubmissionHistoryQueryDto } from './dto/submission-history-query.dto/submission-history-query.dto';
import { SubmissionQueryDto } from './dto/submission-query.dto/submission-query.dto';
import { SubmissionRoutingHistoryQueryDto } from './dto/submission-routing-history-query.dto/submission-routing-history-query.dto';
import { SubmissionStatusHistoryQueryDto } from './dto/submission-status-history-query.dto/submission-status-history-query.dto';
import { UpdateSubmissionDto } from './dto/update-submission.dto/update-submission.dto';
import { CreateDocumentClassificationRequestDto } from './dto/create-document-classification-request.dto/create-document-classification-request.dto';

interface AuthenticatedRequest extends Request {
  user: Step6Actor & {
    username: string;
    roleId: number;
  };
}

@Controller('submissions')
@UseGuards(JwtAuthGuard)
export class SubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  // POST /api/submissions
  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateSubmissionDto) {
    return this.submissionsService.create(
      {
        submissionNumber: dto.submission_number,
        title: dto.title,
        description: dto.description,
        notes: dto.notes,
        submissionType: dto.submission_type,
        classification: dto.classification,
        caseId: dto.case_id,
        caseFileId: dto.case_file_id,
        documentId: dto.document_id,
        departmentId: dto.department_id,
        sectionId: dto.section_id,
        assigneeId: dto.assignee_id,
        reason: dto.reason,
      },
      req.user,
    );
  }

  // POST /api/submissions/document-classification-requests
  @Post('document-classification-requests')
  createDocumentClassificationRequest(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateDocumentClassificationRequestDto,
  ) {
    return this.submissionsService.createDocumentClassificationRequest(
      {
        documentId: dto.document_id,
        requestedClassification: dto.requested_classification,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // GET /api/submissions
  @Get()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: SubmissionQueryDto,
  ) {
    return this.submissionsService.findAll(req.user, query);
  }

  // GET /api/submissions/:id/status-history
  @Get(':id/status-history')
  findStatusHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: SubmissionStatusHistoryQueryDto,
  ) {
    return this.submissionsService.findStatusHistory(req.user, id, query);
  }

  // GET /api/submissions/:id/routing-history
  @Get(':id/routing-history')
  findRoutingHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: SubmissionRoutingHistoryQueryDto,
  ) {
    return this.submissionsService.findRoutingHistory(req.user, id, query);
  }

  // GET /api/submissions/:id/lineage
  @Get(':id/lineage')
  findLineage(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: SubmissionHistoryQueryDto,
  ) {
    return this.submissionsService.findLineage(req.user, id, query);
  }

  // GET /api/submissions/:id
  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.submissionsService.findOne(req.user, id);
  }

  // PATCH /api/submissions/:id
  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSubmissionDto,
  ) {
    return this.submissionsService.update(
      {
        submissionId: id,
        title: dto.title,
        description: dto.description,
        classification: dto.classification,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // POST /api/submissions/:id/submit
  @Post(':id/submit')
  submit(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmissionDecisionDto,
  ) {
    return this.submissionsService.submit(
      { submissionId: id, reason: dto.reason, notes: dto.notes },
      req.user,
    );
  }

  // POST /api/submissions/:id/resubmit
  @Post(':id/resubmit')
  resubmit(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResubmitSubmissionDto,
  ) {
    return this.submissionsService.resubmit(
      {
        submissionId: id,
        submissionNumber: dto.submission_number,
        title: dto.title,
        description: dto.description,
        notes: dto.notes,
        classification: dto.classification,
        sectionId: dto.section_id,
        assigneeId: dto.assignee_id,
        reason: dto.reason,
      },
      req.user,
    );
  }

  // PATCH /api/submissions/:id/route
  @Patch(':id/route')
  route(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RouteSubmissionDto,
  ) {
    return this.submissionsService.route(
      {
        submissionId: id,
        toDepartmentId: dto.to_department_id,
        toSectionId: dto.to_section_id,
        toAssigneeId: dto.to_assignee_id,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // PATCH /api/submissions/:id/approve
  @Patch(':id/approve')
  approve(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmissionDecisionDto,
  ) {
    return this.submissionsService.approve(
      { submissionId: id, reason: dto.reason, notes: dto.notes },
      req.user,
    );
  }

  // PATCH /api/submissions/:id/reject
  @Patch(':id/reject')
  reject(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmissionDecisionDto,
  ) {
    return this.submissionsService.reject(
      { submissionId: id, reason: dto.reason, notes: dto.notes },
      req.user,
    );
  }

  // PATCH /api/submissions/:id/return
  @Patch(':id/return')
  returnToSubmitter(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmissionDecisionDto,
  ) {
    return this.submissionsService.returnToSubmitter(
      { submissionId: id, reason: dto.reason, notes: dto.notes },
      req.user,
    );
  }

  // PATCH /api/submissions/:id/cancel
  @Patch(':id/cancel')
  cancel(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmissionDecisionDto,
  ) {
    return this.submissionsService.cancel(
      { submissionId: id, reason: dto.reason, notes: dto.notes },
      req.user,
    );
  }
}
