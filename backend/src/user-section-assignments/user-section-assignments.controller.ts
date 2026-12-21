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
  AssignmentActor,
  UserSectionAssignmentsService,
} from './user-section-assignments.service';
import {
  AdministrativeCorrectionCandidateQueryDto,
  AdministrativeCorrectionSectionQueryDto,
} from './dto/administrative-correction-query.dto/administrative-correction-query.dto';
import { AdministrativeSectionCorrectionDto } from './dto/administrative-section-correction.dto/administrative-section-correction.dto';
import { AssignmentHistoryQueryDto } from './dto/assignment-history-query.dto/assignment-history-query.dto';
import { AssignmentScopeQueryDto } from './dto/assignment-scope-query.dto/assignment-scope-query.dto';
import { DeactivateSectionAssignmentDto } from './dto/deactivate-section-assignment.dto/deactivate-section-assignment.dto';
import { InitialSectionAssignmentDto } from './dto/initial-section-assignment.dto/initial-section-assignment.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
  user: AssignmentActor & {
    username: string;
    roleId: number;
  };
}

@Controller('user-section-assignments')
@UseGuards(JwtAuthGuard)
export class UserSectionAssignmentsController {
  constructor(
    private readonly assignmentsService: UserSectionAssignmentsService,
  ) {}

  // POST /api/user-section-assignments/initial-setup
  @Post('initial-setup')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  assignInitial(
    @Req() req: AuthenticatedRequest,
    @Body() dto: InitialSectionAssignmentDto,
  ) {
    return this.assignmentsService.assignInitial({
      userId: dto.user_id,
      sectionId: dto.section_id,
      isResponsibleOfficer: dto.is_responsible_officer ?? false,
      startDate: dto.start_date,
      reason: dto.reason,
      actorUserId: req.user.userId,
    });
  }

  // POST /api/user-section-assignments/administrative-correction
  // Dedicated Admin-only roster correction; never an assignment approval.
  @Post('administrative-correction')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  administrativeCorrection(
    @Req() req: AuthenticatedRequest,
    @Body() dto: AdministrativeSectionCorrectionDto,
  ) {
    return this.assignmentsService.administrativeCorrection({
      sectionId: dto.section_id,
      assignments: dto.assignments.map((entry) => ({
        userId: entry.user_id,
        isResponsibleOfficer: entry.is_responsible_officer ?? false,
      })),
      reason: dto.reason,
      actorUserId: req.user.userId,
    });
  }

  // GET /api/user-section-assignments/administrative-correction/roster
  // Active roster for the Admin correction modal. Declared before /:id.
  @Get('administrative-correction/roster')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  correctionRoster(
    @Req() req: AuthenticatedRequest,
    @Query() query: AdministrativeCorrectionSectionQueryDto,
  ) {
    return this.assignmentsService.findAdministrativeRoster(
      req.user,
      query.section_id,
    );
  }

  // GET /api/user-section-assignments/administrative-correction/candidates
  // Same-Department eligible users, including current Section members.
  @Get('administrative-correction/candidates')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  correctionCandidates(
    @Req() req: AuthenticatedRequest,
    @Query() query: AdministrativeCorrectionCandidateQueryDto,
  ) {
    return this.assignmentsService.findAdministrativeCandidates(
      req.user,
      query.section_id,
      query.query,
    );
  }

  // GET /api/user-section-assignments/me
  @Get('me')
  findMyHistory(
    @Req() req: AuthenticatedRequest,
    @Query() query: AssignmentHistoryQueryDto,
  ) {
    return this.assignmentsService.findMyHistory(
      req.user.userId,
      query,
    );
  }

  // GET /api/user-section-assignments/me/:id
  @Get('me/:id')
  findMyHistoryById(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.assignmentsService.findMyHistoryById(
      req.user.userId,
      id,
    );
  }

  // GET /api/user-section-assignments
  // Department/section scoped; filters can never widen the actor's scope.
  @Get()
  findScoped(
    @Req() req: AuthenticatedRequest,
    @Query() query: AssignmentScopeQueryDto,
  ) {
    return this.assignmentsService.findScoped(req.user, query);
  }

  // GET /api/user-section-assignments/:id
  @Get(':id')
  findScopedById(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: AssignmentScopeQueryDto,
  ) {
    return this.assignmentsService.findScopedById(
      req.user,
      id,
      query,
    );
  }

  // PATCH /api/user-section-assignments/:id/deactivate
  @Patch(':id/deactivate')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeactivateSectionAssignmentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.assignmentsService.deactivateAssignment({
      assignmentId: id,
      reason: dto.reason,
      actorUserId: req.user.userId,
    });
  }
}
