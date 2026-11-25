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
  AssistantSecretaryMappingsService,
  MappingActor,
} from './assistant-secretary-mappings.service';
import { CreateMappingDto } from './dto/create-mapping.dto/create-mapping.dto';
import { EndMappingDto } from './dto/end-mapping.dto/end-mapping.dto';
import { MappingHistoryQueryDto } from './dto/mapping-history-query.dto/mapping-history-query.dto';
import { MappingScopeQueryDto } from './dto/mapping-scope-query.dto/mapping-scope-query.dto';
import { ReassignMappingDto } from './dto/reassign-mapping.dto/reassign-mapping.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
  user: MappingActor & {
    username: string;
    roleId: number;
  };
}

@Controller('assistant-secretary-mappings')
@UseGuards(JwtAuthGuard)
export class AssistantSecretaryMappingsController {
  constructor(
    private readonly mappingsService: AssistantSecretaryMappingsService,
  ) {}

  // POST /api/assistant-secretary-mappings
  @Post()
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  assign(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateMappingDto,
  ) {
    return this.mappingsService.assign({
      userId: dto.user_id,
      departmentId: dto.department_id,
      startDate: dto.start_date,
      reason: dto.reason,
      notes: dto.notes,
      actorUserId: req.user.userId,
    });
  }

  // POST /api/assistant-secretary-mappings/reassign
  @Post('reassign')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  reassign(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ReassignMappingDto,
  ) {
    return this.mappingsService.reassign({
      userId: dto.user_id,
      targetDepartmentId: dto.target_department_id,
      startDate: dto.start_date,
      reason: dto.reason,
      notes: dto.notes,
      actorUserId: req.user.userId,
    });
  }

  // GET /api/assistant-secretary-mappings/me
  @Get('me')
  findMyHistory(
    @Req() req: AuthenticatedRequest,
    @Query() query: MappingHistoryQueryDto,
  ) {
    return this.mappingsService.findMyHistory(req.user.userId, query);
  }

  // GET /api/assistant-secretary-mappings/me/:id
  @Get('me/:id')
  findMyHistoryById(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.mappingsService.findMyHistoryById(req.user.userId, id);
  }

  // GET /api/assistant-secretary-mappings
  // Department scoped; filters can never widen the actor's scope.
  @Get()
  findScoped(
    @Req() req: AuthenticatedRequest,
    @Query() query: MappingScopeQueryDto,
  ) {
    return this.mappingsService.findScoped(req.user, query);
  }

  // GET /api/assistant-secretary-mappings/:id
  @Get(':id')
  findScopedById(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: MappingScopeQueryDto,
  ) {
    return this.mappingsService.findScopedById(req.user, id, query);
  }

  // PATCH /api/assistant-secretary-mappings/:id/end
  @Patch(':id/end')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  end(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EndMappingDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mappingsService.endMapping({
      mappingId: id,
      reason: dto.reason,
      notes: dto.notes,
      actorUserId: req.user.userId,
    });
  }
}
