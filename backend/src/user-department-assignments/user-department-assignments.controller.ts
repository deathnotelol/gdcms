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
  DepartmentAssignmentActor,
  UserDepartmentAssignmentsService,
} from './user-department-assignments.service';
import { AssignUserDepartmentDto } from './dto/assign-user-department.dto/assign-user-department.dto';
import { DepartmentAssignmentHistoryQueryDto } from './dto/department-assignment-history-query.dto/department-assignment-history-query.dto';
import { DepartmentAssignmentScopeQueryDto } from './dto/department-assignment-scope-query.dto/department-assignment-scope-query.dto';
import { EndDepartmentAssignmentDto } from './dto/end-department-assignment.dto/end-department-assignment.dto';
import { TransferUserDepartmentDto } from './dto/transfer-user-department.dto/transfer-user-department.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
  user: DepartmentAssignmentActor & {
    username: string;
    roleId: number;
  };
}

@Controller('user-department-assignments')
@UseGuards(JwtAuthGuard)
export class UserDepartmentAssignmentsController {
  constructor(
    private readonly assignmentsService: UserDepartmentAssignmentsService,
  ) {}

  // POST /api/user-department-assignments
  @Post()
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  assign(
    @Req() req: AuthenticatedRequest,
    @Body() dto: AssignUserDepartmentDto,
  ) {
    return this.assignmentsService.assign({
      userId: dto.user_id,
      departmentId: dto.department_id,
      startDate: dto.start_date,
      reason: dto.reason,
      actorUserId: req.user.userId,
    });
  }

  // POST /api/user-department-assignments/transfer
  @Post('transfer')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  transfer(
    @Req() req: AuthenticatedRequest,
    @Body() dto: TransferUserDepartmentDto,
  ) {
    return this.assignmentsService.transfer({
      userId: dto.user_id,
      targetDepartmentId: dto.target_department_id,
      startDate: dto.start_date,
      reason: dto.reason,
      actorUserId: req.user.userId,
    });
  }

  // GET /api/user-department-assignments/me
  @Get('me')
  findMyHistory(
    @Req() req: AuthenticatedRequest,
    @Query() query: DepartmentAssignmentHistoryQueryDto,
  ) {
    return this.assignmentsService.findMyHistory(
      req.user.userId,
      query,
    );
  }

  // GET /api/user-department-assignments/me/:id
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

  // GET /api/user-department-assignments
  // Department scoped; filters can never widen the actor's scope.
  @Get()
  findScoped(
    @Req() req: AuthenticatedRequest,
    @Query() query: DepartmentAssignmentScopeQueryDto,
  ) {
    return this.assignmentsService.findScoped(req.user, query);
  }

  // GET /api/user-department-assignments/:id
  @Get(':id')
  findScopedById(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: DepartmentAssignmentScopeQueryDto,
  ) {
    return this.assignmentsService.findScopedById(
      req.user,
      id,
      query,
    );
  }

  // PATCH /api/user-department-assignments/:id/end
  @Patch(':id/end')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  end(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EndDepartmentAssignmentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.assignmentsService.endAssignment({
      assignmentId: id,
      reason: dto.reason,
      actorUserId: req.user.userId,
    });
  }
}
