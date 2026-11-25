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

import { SecurityEventsService } from './security-events.service';
import { CreateSecurityEventDto } from './dto/create-security-event.dto/create-security-event.dto';
import { SecurityEventQueryDto } from './dto/security-event-query.dto/security-event-query.dto';
import { SecurityEventHistoryQueryDto } from './dto/security-event-history-query.dto/security-event-history-query.dto';
import { CreateSecurityEventOccurrenceDto } from './dto/create-security-event-occurrence.dto/create-security-event-occurrence.dto';
import { UpdateSecurityEventStatusDto } from './dto/update-security-event-status.dto/update-security-event-status.dto';

interface AuthenticatedRequest extends Request {
  ip?: string;
  user: Step6Actor & {
    username: string;
    roleId: number;
  };
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

@Controller('security-events')
@UseGuards(JwtAuthGuard)
export class SecurityEventsController {
  constructor(private readonly securityEventsService: SecurityEventsService) {}

  // POST /api/security-events
  @Post()
  record(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateSecurityEventDto,
  ) {
    return this.securityEventsService.record(
      {
        eventType: dto.event_type,
        severity: dto.severity,
        reason: dto.reason,
        description: dto.description,
        targetType: dto.target_type,
        targetId: dto.target_id,
        departmentId: dto.department_id,
        sectionId: dto.section_id,
        details: dto.details,
        occurredAt: dto.occurred_at,
        ipAddress: dto.ip_address ?? req.ip,
        userAgent: dto.user_agent ?? firstHeader(req.headers['user-agent']),
        actorUserId: req.user.userId,
      },
      req.user,
    );
  }

  // GET /api/security-events
  @Get()
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer', 'assistant_secretary')
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: SecurityEventQueryDto,
  ) {
    return this.securityEventsService.findAll(req.user, query);
  }

  // GET /api/security-events/:id
  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer', 'assistant_secretary')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.securityEventsService.findOne(req.user, id);
  }

  // POST /api/security-events/:id/occurrences — appends an immutable occurrence
  @Post(':id/occurrences')
  recordOccurrence(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateSecurityEventOccurrenceDto,
  ) {
    return this.securityEventsService.recordOccurrence(
      {
        eventId: id,
        reason: dto.reason,
        description: dto.description,
        details: dto.details,
        occurredAt: dto.occurred_at,
        ipAddress: dto.ip_address ?? req.ip,
        userAgent: dto.user_agent ?? firstHeader(req.headers['user-agent']),
      },
      req.user,
    );
  }

  // GET /api/security-events/:id/occurrences — read-only derived history
  @Get(':id/occurrences')
  findOccurrences(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: SecurityEventHistoryQueryDto,
  ) {
    return this.securityEventsService.findOccurrences(req.user, id, query);
  }

  // GET /api/security-events/:id/transitions — read-only status history
  @Get(':id/transitions')
  findTransitions(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: SecurityEventHistoryQueryDto,
  ) {
    return this.securityEventsService.findTransitions(req.user, id, query);
  }

  // PATCH /api/security-events/:id/status
  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer')
  updateStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSecurityEventStatusDto,
  ) {
    return this.securityEventsService.updateStatus(
      {
        eventId: id,
        status: dto.status,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }
}
