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
import { Step6Actor } from '../document-access/document-access.service';

import { IncomingLettersService } from './incoming-letters.service';
import { ChangeLetterStatusDto } from './dto/change-letter-status.dto/change-letter-status.dto';
import { CreateIncomingLetterDto } from './dto/create-incoming-letter.dto/create-incoming-letter.dto';
import { IncomingLetterQueryDto } from './dto/incoming-letter-query.dto/incoming-letter-query.dto';
import { IncomingLetterRoutingHistoryQueryDto } from './dto/incoming-letter-routing-history-query.dto/incoming-letter-routing-history-query.dto';
import { IncomingLetterStatusHistoryQueryDto } from './dto/incoming-letter-status-history-query.dto/incoming-letter-status-history-query.dto';
import { RouteIncomingLetterDto } from './dto/route-incoming-letter.dto/route-incoming-letter.dto';
import { UpdateIncomingLetterDto } from './dto/update-incoming-letter.dto/update-incoming-letter.dto';

interface AuthenticatedRequest extends Request {
  user: Step6Actor & {
    username: string;
    roleId: number;
  };
}

@Controller('incoming-letters')
@UseGuards(JwtAuthGuard)
export class IncomingLettersController {
  constructor(
    private readonly incomingLettersService: IncomingLettersService,
  ) {}

  // POST /api/incoming-letters
  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateIncomingLetterDto) {
    return this.incomingLettersService.create(
      {
        registryNumber: dto.registry_number,
        referenceNumber: dto.reference_number,
        sender: dto.sender,
        subject: dto.subject,
        description: dto.description,
        receivedDate: dto.received_date,
        classification: dto.classification,
        departmentId: dto.department_id,
        sectionId: dto.section_id,
        caseId: dto.case_id,
        assigneeId: dto.assignee_id,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // GET /api/incoming-letters
  @Get()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: IncomingLetterQueryDto,
  ) {
    return this.incomingLettersService.findAll(req.user, query);
  }

  // GET /api/incoming-letters/:id/status-history
  @Get(':id/status-history')
  findStatusHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: IncomingLetterStatusHistoryQueryDto,
  ) {
    return this.incomingLettersService.findStatusHistory(req.user, id, query);
  }

  // GET /api/incoming-letters/:id/routing-history
  @Get(':id/routing-history')
  findRoutingHistory(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: IncomingLetterRoutingHistoryQueryDto,
  ) {
    return this.incomingLettersService.findRoutingHistory(req.user, id, query);
  }

  // GET /api/incoming-letters/:id
  @Get(':id')
  findOne(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.incomingLettersService.findOne(req.user, id);
  }

  // PATCH /api/incoming-letters/:id
  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateIncomingLetterDto,
  ) {
    return this.incomingLettersService.update(
      {
        letterId: id,
        sender: dto.sender,
        subject: dto.subject,
        description: dto.description,
        receivedDate: dto.received_date,
        classification: dto.classification,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // PATCH /api/incoming-letters/:id/route
  @Patch(':id/route')
  route(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RouteIncomingLetterDto,
  ) {
    return this.incomingLettersService.route(
      {
        letterId: id,
        departmentId: dto.department_id,
        sectionId: dto.section_id,
        caseId: dto.case_id,
        assigneeId: dto.assignee_id,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }

  // PATCH /api/incoming-letters/:id/status
  @Patch(':id/status')
  changeStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeLetterStatusDto,
  ) {
    return this.incomingLettersService.changeStatus(
      {
        letterId: id,
        status: dto.status,
        reason: dto.reason,
        notes: dto.notes,
      },
      req.user,
    );
  }
}
