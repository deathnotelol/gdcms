import {
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

const SET_UTC_SESSION_SQL = "SET time_zone = '+00:00'";

/**
 * TypeORM's `timezone: 'Z'` option controls JS<->mysql2 value conversion. It
 * does not set the MySQL session time zone used by `CURRENT_TIMESTAMP(6)`
 * defaults and server-side date functions. This initializer pins every pooled
 * connection to UTC before application queries run.
 *
 * Server-level `default-time-zone='+00:00'` remains the recommended baseline
 * for migration CLI sessions and any non-application database clients.
 */
@Injectable()
export class UtcSessionInitializer implements OnModuleInit {
  private readonly logger = new Logger(UtcSessionInitializer.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    const pool = (this.dataSource.driver as { pool?: any }).pool;

    if (pool && typeof pool.on === 'function') {
      pool.on('connection', (connection: any) => {
        if (!connection || typeof connection.query !== 'function') {
          return;
        }

        connection.query(SET_UTC_SESSION_SQL, (error: Error | null) => {
          if (error) {
            this.logger.error(
              'Failed to set UTC time zone on a newly opened MySQL connection.',
            );
          }
        });
      });
    }

    try {
      await this.dataSource.query(SET_UTC_SESSION_SQL);
    } catch {
      throw new InternalServerErrorException(
        'Unable to initialize the MySQL session in UTC.',
      );
    }
  }
}
