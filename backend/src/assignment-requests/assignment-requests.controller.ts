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
  AssignmentRequestActor,
  AssignmentRequestsService,
} from './assignment-requests.service';
import { ApproveAssignmentRequestDto } from './dto/approve-assignment-request.dto/approve-assignment-request.dto';
import { AssignmentRequestHistoryQueryDto } from './dto/assignment-request-history-query.dto/assignment-request-history-query.dto';
import { AssignmentRequestScopeQueryDto } from './dto/assignment-request-scope-query.dto/assignment-request-scope-query.dto';
import { CancelAssignmentRequestDto } from './dto/cancel-assignment-request.dto/cancel-assignment-request.dto';
import { CreateAssignmentRequestDto } from './dto/create-assignment-request.dto/create-assignment-request.dto';
import { RejectAssignmentRequestDto } from './dto/reject-assignment-request.dto/reject-assignment-request.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
  user: AssignmentRequestActor & {
    username: string;
    roleId: number;
  };
}

@Controller('assignment-requests')
@UseGuards(JwtAuthGuard)
export class AssignmentRequestsController {
  constructor(private readonly requestsService: AssignmentRequestsService) {}

  // POST /api/assignment-requests
  // Origination is limited to the approved operational roles. System
  // Administrators use the separate administrative-correction path.
  @Post()
  @UseGuards(RolesGuard)
  @Roles('assistant_secretary', 'officer', 'staff')
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateAssignmentRequestDto,
  ) {
    return this.requestsService.create(
      {
        requestType: dto.request_type,
        action: dto.action,
        userId: dto.user_id,
        externalFullName: dto.external_officer_full_name,
        externalEmail: dto.external_officer_email,
        externalUsername: dto.external_officer_username,
        targetDepartmentId: dto.target_department_id,
        targetSectionId: dto.target_section_id,
        assignmentId: dto.assignment_id,
        mappingId: dto.mapping_id,
        isResponsibleOfficer: dto.is_responsible_officer,
        reason: dto.reason,
        notes: dto.notes,
        approvalEvidence: dto.approval_evidence,
      },
      req.user,
    );
  }

  // GET /api/assignment-requests/me
  @Get('me')
  findMyHistory(
    @Req() req: AuthenticatedRequest,
    @Query() query: AssignmentRequestHistoryQueryDto,
  ) {
    return this.requestsService.findMyHistory(req.user.userId, query);
  }

  // GET /api/assignment-requests/me/:id
  @Get('me/:id')
  findMyHistoryById(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.requestsService.findMyHistoryById(req.user.userId, id);
  }

  // GET /api/assignment-requests
  @Get()
  findScoped(
    @Req() req: AuthenticatedRequest,
    @Query() query: AssignmentRequestScopeQueryDto,
  ) {
    return this.requestsService.findScoped(req.user, query);
  }

  // GET /api/assignment-requests/:id/evidence
  // Official approval evidence: restricted to System Administrator and
  // Department Assistant Secretary workflows via a separate DTO/mapper path.
  @Get(':id/evidence')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'assistant_secretary')
  findEvidenceById(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.requestsService.findEvidenceById(req.user, id);
  }

  // GET /api/assignment-requests/:id
  @Get(':id')
  findScopedById(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: AssignmentRequestScopeQueryDto,
  ) {
    return this.requestsService.findScopedById(req.user, id, query);
  }

  // PATCH /api/assignment-requests/:id/approve
  @Patch(':id/approve')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'assistant_secretary')
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: ApproveAssignmentRequestDto,
  ) {
    return this.requestsService.approve(
      id,
      req.user,
      dto.reason,
      dto.notes,
    );
  }

  // PATCH /api/assignment-requests/:id/reject
  @Patch(':id/reject')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'assistant_secretary')
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: RejectAssignmentRequestDto,
  ) {
    return this.requestsService.reject(id, req.user, dto.reason, dto.notes);
  }

  // PATCH /api/assignment-requests/:id/cancel
  @Patch(':id/cancel')
  cancel(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: CancelAssignmentRequestDto,
  ) {
    return this.requestsService.cancel(id, req.user, dto.reason, dto.notes);
  }
}
