import {
  Body,
  Controller,
  Delete,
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
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import {
  CaseTypeActor,
  CaseTypesService,
} from './case-types.service';
import { CreateCaseTypeDto } from './dto/create-case-type.dto/create-case-type.dto';
import { UpdateCaseTypeDto } from './dto/update-case-type.dto/update-case-type.dto';
import { CaseTypeStatusDto } from './dto/case-type-status.dto/case-type-status.dto';
import { CaseTypeQueryDto } from './dto/case-type-query.dto/case-type-query.dto';

interface AuthenticatedRequest extends Request {
  user: CaseTypeActor & {
    username: string;
  };
}

function caseTypeActor(req: AuthenticatedRequest): CaseTypeActor {
  return {
    userId: req.user.userId,
    roleCode: req.user.roleCode,
    departmentId: req.user.departmentId ?? null,
  };
}

@Controller('case-types')
export class CaseTypesController {
  constructor(private readonly caseTypesService: CaseTypesService) {}

  // POST /api/case-types
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('system_administrator', 'officer')
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateCaseTypeDto) {
    return this.caseTypesService.create(
      {
        departmentId: dto.department_id,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        notes: dto.notes,
      },
      caseTypeActor(req),
    );
  }

  // GET /api/case-types
  @Get()
  @UseGuards(JwtAuthGuard)
  findAll(@Req() req: AuthenticatedRequest, @Query() query: CaseTypeQueryDto) {
    return this.caseTypesService.findAll(query, caseTypeActor(req));
  }

  // GET /api/case-types/:id
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.caseTypesService.findOne(id, caseTypeActor(req));
  }

  // PATCH /api/case-types/:id
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('system_administrator', 'officer')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateCaseTypeDto,
  ) {
    return this.caseTypesService.update(
      id,
      {
        name: dto.name,
        description: dto.description,
        notes: dto.notes,
      },
      caseTypeActor(req),
    );
  }

  // PATCH /api/case-types/:id/deactivate
  @Patch(':id/deactivate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('system_administrator', 'officer')
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: CaseTypeStatusDto,
  ) {
    return this.caseTypesService.deactivate(
      id,
      { reason: dto.reason, notes: dto.notes },
      caseTypeActor(req),
    );
  }

  // PATCH /api/case-types/:id/activate
  @Patch(':id/activate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('system_administrator', 'officer')
  activate(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: CaseTypeStatusDto,
  ) {
    return this.caseTypesService.activate(
      id,
      { reason: dto.reason, notes: dto.notes },
      caseTypeActor(req),
    );
  }

  // DELETE /api/case-types/:id — retained for administrators only; the UI
  // exposes deactivation as the supported lifecycle action.
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('system_administrator')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Body() dto: CaseTypeStatusDto,
  ) {
    return this.caseTypesService.remove(
      id,
      { reason: dto.reason, notes: dto.notes },
      caseTypeActor(req),
    );
  }
}
