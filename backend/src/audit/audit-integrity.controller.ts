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

import { AuditIntegrityService } from './audit-integrity.service';
import { AuditIntegrityQueryDto } from './dto/audit-integrity-query.dto/audit-integrity-query.dto';

interface AuthenticatedRequest extends Request {
  user: Step6Actor & {
    username: string;
    roleId: number;
  };
}

@Controller('audit-integrity-checks')
@UseGuards(JwtAuthGuard)
export class AuditIntegrityController {
  constructor(private readonly integrityService: AuditIntegrityService) {}

  // POST /api/audit-integrity-checks
  @Post()
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  run(@Req() req: AuthenticatedRequest, @Body() dto: AuditIntegrityQueryDto) {
    return this.integrityService.run(req.user, dto);
  }

  // GET /api/audit-integrity-checks
  @Get()
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer')
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: AuditIntegrityQueryDto,
  ) {
    return this.integrityService.findAll(req.user, query);
  }

  // GET /api/audit-integrity-checks/:id
  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles('system_administrator', 'executive_officer')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.integrityService.findOne(req.user, id);
  }
}
