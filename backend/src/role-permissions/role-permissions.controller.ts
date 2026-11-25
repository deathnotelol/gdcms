import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
  Req,
} from '@nestjs/common';

import { RolePermissionsService } from './role-permissions.service';
import { AssignPermissionDto } from './dto/assign-permission.dto/assign-permission.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RevokePermissionDto } from './dto/revoke-permission.dto/revoke-permission.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles/roles.guard';

@Controller('role-permissions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RolePermissionsController {
  constructor(
    private readonly rolePermissionsService: RolePermissionsService,
  ) { }

  @Roles('system_administrator')
  @Post(':roleId')
  assignPermission(
    @Param('roleId', ParseIntPipe) roleId: number,
    @Body() dto: AssignPermissionDto,
    @Req() req: any,
  ) {
    return this.rolePermissionsService.assignPermission(
      roleId,
      dto.permission_id,
      dto.reason,
      req.user.userId,
    );
  }

  @Roles('system_administrator')
  @Get(':roleId')
  findPermissionsByRole(
    @Param('roleId', ParseIntPipe) roleId: number,
  ) {
    return this.rolePermissionsService.findPermissionsByRole(roleId);
  }

  @Roles('system_administrator')
  @Delete(':roleId/:permissionId')
  revokePermission(
    @Param('roleId', ParseIntPipe) roleId: number,
    @Param('permissionId', ParseIntPipe) permissionId: number,
    @Body() dto: RevokePermissionDto,
    @Req() req: any,
  ) {
    return this.rolePermissionsService.revokePermission(
      roleId,
      permissionId,
      dto.reason,
      req.user.userId,
    );
  }
}