
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
  Request
} from '@nestjs/common';

import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UserLifecycleDto } from './dto/user-lifecycle.dto';


@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
  ) { }

  // Create User

  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  @Post()
  create(@Body() body: CreateUserDto, @Request() req: any) {
    return this.usersService.create(body, req.user.userId);
  }

  // Get All Users
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  // Update Own Profile
  @Patch('me/profile')
  updateProfile(
    @Request() req: any,
    @Body() body: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(
      req.user.userId,
      body,
    );
  }

  // Change Own Password
  @Patch('me/password')
  changePassword(
    @Request() req: any,
    @Body() body: ChangePasswordDto,
  ) {
    return this.usersService.changePassword(
      req.user.userId,
      body,
    );
  }



  // Update User (Admin Only)
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateUserDto,
    @Request() req: any,
  ) {
    return this.usersService.update(id, body, req.user.userId);
  }


  // Deactivate User
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  @Patch(':id/deactivate')
  deactivate(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: any,
    @Body() body: UserLifecycleDto,
  ) {
    return this.usersService.deactivate(
      id,
      req.user.userId,
      body.reason,
    );
  }

  // Activate User
  @UseGuards(RolesGuard)
  @Roles('system_administrator')
  @Patch(':id/activate')
  activate(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: any,
    @Body() body: UserLifecycleDto,
  ) {
    return this.usersService.activate(
      id,
      req.user.userId,
      body.reason,
    );
  }
}
