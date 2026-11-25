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

import { ArchivesService } from './archives.service';
import { ArchiveActionDto } from './dto/archive-action.dto/archive-action.dto';
import { ArchiveQueryDto } from './dto/archive-query.dto/archive-query.dto';
import { ArchiveRecordHistoryQueryDto } from './dto/archive-record-history-query.dto/archive-record-history-query.dto';
import { CreateArchiveDto } from './dto/create-archive.dto/create-archive.dto';

interface AuthenticatedRequest extends Request {
  user: Step6Actor & {
    username: string;
    roleId: number;
  };
}

@Controller('archives')
@UseGuards(JwtAuthGuard)
export class ArchivesController {
  constructor(private readonly archivesService: ArchivesService) {}

  // POST /api/archives
  @Post()
  @UseGuards(RolesGuard)
  @Roles('assistant_secretary', 'officer', 'staff')
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateArchiveDto) {
    return this.archivesService.create(
      {
        archiveNumber: dto.archive_number,
        sourceType: dto.source_type,
        sourceId: dto.source_id,
        title: dto.title,
        classification: dto.classification,
        departmentId: dto.department_id,
        sectionId: dto.section_id,
        retentionPolicy: dto.retention_policy,
        retentionUntil: dto.retention_until,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // GET /api/archives
  @Get()
  findAll(@Req() req: AuthenticatedRequest, @Query() query: ArchiveQueryDto) {
    return this.archivesService.findAll(req.user, query);
  }

  // GET /api/archives/:id/history
  @Get(':id/history')
  findHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ArchiveRecordHistoryQueryDto,
  ) {
    return this.archivesService.findHistory(req.user, id, query);
  }

  // GET /api/archives/:id
  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.archivesService.findOne(req.user, id);
  }

  // POST /api/archives/:id/restore
  @Post(':id/restore')
  @UseGuards(RolesGuard)
  @Roles('assistant_secretary', 'officer', 'staff')
  restore(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ArchiveActionDto,
  ) {
    return this.archivesService.restore(
      { archiveId: id, reason: dto.reason, notes: dto.notes },
      req.user,
    );
  }

  // POST /api/archives/:id/retrieve
  @Post(':id/retrieve')
  @UseGuards(RolesGuard)
  @Roles('assistant_secretary', 'officer', 'staff')
  retrieve(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ArchiveActionDto,
  ) {
    return this.archivesService.retrieve(
      { archiveId: id, reason: dto.reason, notes: dto.notes },
      req.user,
    );
  }

  // POST /api/archives/:id/download
  @Post(':id/download')
  @UseGuards(RolesGuard)
  @Roles('assistant_secretary', 'officer', 'staff')
  download(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ArchiveActionDto,
  ) {
    return this.archivesService.download(
      { archiveId: id, reason: dto.reason, notes: dto.notes },
      req.user,
    );
  }
}
