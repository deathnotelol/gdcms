import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { DocumentAccessModule } from '../document-access/document-access.module';

import { IncomingLetter } from './incoming-letter.entity/incoming-letter.entity';
import { IncomingLetterRoutingHistory } from './incoming-letter.entity/incoming-letter-routing-history.entity/incoming-letter-routing-history.entity';
import { IncomingLetterStatusHistory } from './incoming-letter.entity/incoming-letter-status-history.entity/incoming-letter-status-history.entity';
import { IncomingLettersController } from './incoming-letters.controller';
import { IncomingLettersService } from './incoming-letters.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IncomingLetter,
      IncomingLetterStatusHistory,
      IncomingLetterRoutingHistory,
    ]),
    DocumentAccessModule,
    AuditModule,
    GuardsModule,
  ],
  controllers: [IncomingLettersController],
  providers: [IncomingLettersService],
  exports: [IncomingLettersService],
})
export class IncomingLettersModule {}
