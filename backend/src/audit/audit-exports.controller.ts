import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Step6Actor } from '../document-access/document-access.service';

import { AuditExportsService } from './audit-exports.service';
import { CreateAuditExportDto } from './dto/create-audit-export.dto/create-audit-export.dto';
import { AuditExportQueryDto } from './dto/audit-export-query.dto/audit-export-query.dto';

interface AuthenticatedRequest extends Request {
  user: Step6Actor & {
    username: string;
    roleId: number;
  };
}

@Controller('audit-exports')
@UseGuards(JwtAuthGuard)
export class AuditExportsController {
  constructor(private readonly exportsService: AuditExportsService) {}

  // POST /api/audit-exports
  @Post()
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer', 'assistant_secretary')
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateAuditExportDto) {
    return this.exportsService.export(
      {
        format: dto.format,
        reason: dto.reason,
        from_date: dto.from_date,
        to_date: dto.to_date,
        fromDate: dto.fromDate,
        toDate: dto.toDate,
        page: dto.page,
        limit: dto.limit,
        action: dto.action,
        entityType: dto.entity_type,
        entityId: dto.entity_id,
        userId: dto.user_id,
      },
      req.user,
    );
  }

  // GET /api/audit-exports
  @Get()
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer', 'assistant_secretary')
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: AuditExportQueryDto,
  ) {
    return this.exportsService.findAll(req.user, query);
  }

  // GET /api/audit-exports/:id
  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer', 'assistant_secretary')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.exportsService.findOne(req.user, id);
  }
}
