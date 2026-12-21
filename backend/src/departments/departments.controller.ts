import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';

import { DepartmentsService } from './departments.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateDepartmentDto } from './dto/create-department.dto/create-department.dto';
import { DepartmentStatusDto } from './dto/department-status.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto/update-department.dto';

function actorUserId(req: any): number {
  return Number(req.user.userId);
}

@Controller('departments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('system_administrator')
export class DepartmentsController {
  constructor(
    private readonly departmentsService: DepartmentsService,
  ) {}

  // GET /api/departments
  // GET /api/departments?include_inactive=true
  @Get()
  findAll(
    @Query('include_inactive', new DefaultValuePipe(false), ParseBoolPipe)
    includeInactive: boolean,
  ) {
    return this.departmentsService.findAll(includeInactive);
  }

  // GET /api/departments/:id
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.departmentsService.findOne(id);
  }

  // POST /api/departments
  @Post()
  create(@Body() dto: CreateDepartmentDto, @Request() req) {
    return this.departmentsService.create(dto, actorUserId(req));
  }

  // PATCH /api/departments/:id
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDepartmentDto,
    @Request() req,
  ) {
    return this.departmentsService.update(id, dto, actorUserId(req));
  }

  // PATCH /api/departments/:id/deactivate
  @Patch(':id/deactivate')
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DepartmentStatusDto,
    @Request() req,
  ) {
    return this.departmentsService.deactivate(id, actorUserId(req), dto.reason);
  }

  // PATCH /api/departments/:id/activate
  @Patch(':id/activate')
  activate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DepartmentStatusDto,
    @Request() req,
  ) {
    return this.departmentsService.activate(id, actorUserId(req), dto.reason);
  }

  // No DELETE route exists: Department lifecycle is create/view/edit/status only.
}
