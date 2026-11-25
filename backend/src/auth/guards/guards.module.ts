
import { Module } from '@nestjs/common';
import { RolesGuard } from './roles/roles.guard';
import { JwtAuthGuard } from './jwt-auth.guard';

@Module({
  providers: [
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [
    JwtAuthGuard,
    RolesGuard,
  ],
})
export class GuardsModule {}
