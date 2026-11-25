
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
  Req,
} from '@nestjs/common';

import { PermissionsService } from './permissions.service';
import { CreatePermissionDto } from './dto/create-permission.dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto/update-permission.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { DeletePermissionDto } from './dto/delete-permission.dto/delete-permission.dto';
import { RestorePermissionDto } from './dto/restore-permission.dto/restore-permission.dto';
import { ChangePermissionStatusDto } from './dto/change-permission-status.dto/change-permission-status.dto';

@Controller('permissions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('system_administrator')
export class PermissionsController {
  constructor(
    private readonly permissionsService: PermissionsService,
  ) { }

  @Post()
  create(
    @Body() dto: CreatePermissionDto,
    @Req() req: any,
  ) {
    return this.permissionsService.create(
      dto,
      req.user.userId,
    );
  }

  @Get()
  findAll() {
    return this.permissionsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.permissionsService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePermissionDto,
    @Req() req: any,
  ) {
    return this.permissionsService.update(
      id,
      dto,
      req.user.userId,
    );
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeletePermissionDto,
    @Req() req: any,
  ) {
    return this.permissionsService.remove(
      id,
      dto.reason,
      req.user.userId,
    );
  }

  @Post(':id/restore')
  restore(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RestorePermissionDto,
    @Req() req: any,
  ) {
    return this.permissionsService.restore(
      id,
      dto.reason,
      req.user.userId,
    );
  }

  @Patch(':id/deactivate')
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangePermissionStatusDto,
    @Req() req: any,
  ) {
    return this.permissionsService.deactivate(
      id,
      dto.reason,
      req.user.userId,
    );
  }

  @Patch(':id/activate')
  activate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangePermissionStatusDto,
    @Req() req: any,
  ) {
    return this.permissionsService.activate(
      id,
      dto.reason,
      req.user.userId,
    );
  }

}