import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Step6Actor } from '../document-access/document-access.service';

import { AuditTrailService } from './audit-trail.service';
import { AuditTrailQueryDto } from './dto/audit-trail-query.dto/audit-trail-query.dto';

interface AuthenticatedRequest extends Request {
  user: Step6Actor & { username: string; roleId: number };
}

@Controller('audit-trail')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('system_administrator', 'executive_officer', 'assistant_secretary')
export class AuditTrailController {
  constructor(private readonly auditTrailService: AuditTrailService) {}

  @Get()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: AuditTrailQueryDto,
  ) {
    return this.auditTrailService.findAll(req.user, query);
  }

  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.auditTrailService.findOne(req.user, id);
  }
}
