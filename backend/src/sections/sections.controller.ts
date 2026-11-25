import {
    Controller,
    Get,
    Post,
    Patch,
    Param,
    Query,
    Body,
    ParseIntPipe,
    UseGuards,
    Request,
    BadRequestException,
} from '@nestjs/common';

import { SectionsService } from './sections.service';
import type { SectionActor } from './sections.service';

import { CreateSectionDto } from './dto/create-section.dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto/update-section.dto';
import { SectionStatusDto } from './dto/section-status.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

const ORGANIZATION_READ_ROLES = [
    'system_administrator',
    'executive_officer',
    'assistant_secretary',
    'officer',
    'staff',
];

function sectionActor(req: any): SectionActor {
    return {
        userId: req.user.userId,
        roleCode: req.user.roleCode,
        departmentId: req.user.departmentId ?? null,
    };
}

@Controller('sections')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('system_administrator', 'assistant_secretary')
export class SectionsController {
    constructor(
        private readonly sectionsService: SectionsService,
    ) { }

    // POST /api/sections
    @Post()
    create(
        @Body() dto: CreateSectionDto,
        @Request() req,
    ) {
        return this.sectionsService.create(
            dto,
            sectionActor(req),
        );
    }

    // GET /api/sections
    // GET /api/sections?department_id=1
    @Roles(...ORGANIZATION_READ_ROLES)
    @Get()
    findAll(
        @Query('department_id') departmentId?: string,
        @Request() req?,
    ) {
        const parsedDepartmentId =
            departmentId !== undefined
                ? Number(departmentId)
                : undefined;

        if (
            parsedDepartmentId !== undefined &&
            (!Number.isInteger(parsedDepartmentId) ||
                parsedDepartmentId < 1)
        ) {
            throw new BadRequestException('Invalid department_id');
        }

        return this.sectionsService.findAll(
            parsedDepartmentId,
            req ? sectionActor(req) : undefined,
        );
    }

    // GET /api/sections/:id
    @Roles(...ORGANIZATION_READ_ROLES)
    @Get(':id')
    findOne(
        @Param('id', ParseIntPipe) id: number,
        @Request() req,
    ) {
        return this.sectionsService.findOne(id, sectionActor(req));
    }

    // PATCH /api/sections/:id
    @Patch(':id')
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateSectionDto,
        @Request() req,
    ) {
        return this.sectionsService.update(
            id,
            dto,
            sectionActor(req),
        );
    }

    // PATCH /api/sections/:id/deactivate
    @Patch(':id/deactivate')
    deactivate(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: SectionStatusDto,
        @Request() req,
    ) {
        return this.sectionsService.deactivate(
            id,
            dto.reason,
            sectionActor(req),
        );
    }

    // PATCH /api/sections/:id/activate
    @Patch(':id/activate')
    activate(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: SectionStatusDto,
        @Request() req,
    ) {
        return this.sectionsService.activate(
            id,
            dto.reason,
            sectionActor(req),
        );
    }
}
