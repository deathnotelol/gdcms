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
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Step6Actor } from '../document-access/document-access.service';

import { SecurityEventRulesService } from './security-event-rules.service';
import { CreateSecurityEventRuleDto } from './dto/create-security-event-rule.dto/create-security-event-rule.dto';
import { EvaluateSecurityEventDto } from './dto/evaluate-security-event.dto/evaluate-security-event.dto';
import { SecurityEventRuleQueryDto } from './dto/security-event-rule-query.dto/security-event-rule-query.dto';
import { SecurityEventHistoryQueryDto } from './dto/security-event-history-query.dto/security-event-history-query.dto';
import { UpdateSecurityEventRuleDto } from './dto/update-security-event-rule.dto/update-security-event-rule.dto';

interface AuthenticatedRequest extends Request {
  user: Step6Actor & {
    username: string;
    roleId: number;
  };
}

@Controller('security-event-rules')
@UseGuards(JwtAuthGuard)
export class SecurityEventRulesController {
  constructor(private readonly rulesService: SecurityEventRulesService) {}

  // POST /api/security-event-rules
  @Post()
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateSecurityEventRuleDto,
  ) {
    return this.rulesService.create(
      {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        eventType: dto.event_type,
        severity: dto.severity,
        action: dto.action,
        thresholdCount: dto.threshold_count,
        windowMinutes: dto.window_minutes,
        isActive: dto.is_active,
        conditions: dto.conditions,
        reason: dto.reason,
      },
      req.user,
    );
  }

  // POST /api/security-event-rules/evaluate
  @Post('evaluate')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer')
  evaluate(
    @Req() req: AuthenticatedRequest,
    @Body() dto: EvaluateSecurityEventDto,
  ) {
    return this.rulesService.evaluate(
      {
        eventType: dto.event_type,
        severity: dto.severity,
        reason: dto.reason,
        description: dto.description,
        actorUserId: req.user.userId,
        targetType: dto.target_type,
        targetId: dto.target_id,
        departmentId: dto.department_id,
        details: dto.details,
      },
      req.user,
    );
  }

  // GET /api/security-event-rules
  @Get()
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer')
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: SecurityEventRuleQueryDto,
  ) {
    return this.rulesService.findAll(req.user, query);
  }

  // GET /api/security-event-rules/:id
  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.rulesService.findOne(req.user, id);
  }

  // GET /api/security-event-rules/:id/versions — immutable version history
  @Get(':id/versions')
  findVersions(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: SecurityEventHistoryQueryDto,
  ) {
    return this.rulesService.findVersions(req.user, id, query);
  }

  // PATCH /api/security-event-rules/:id — appends a new immutable version
  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSecurityEventRuleDto,
  ) {
    return this.rulesService.update(
      id,
      {
        name: dto.name,
        description: dto.description,
        severity: dto.severity,
        action: dto.action,
        thresholdCount: dto.threshold_count,
        windowMinutes: dto.window_minutes,
        isActive: dto.is_active,
        conditions: dto.conditions,
        reason: dto.reason,
      },
      req.user,
    );
  }
}
