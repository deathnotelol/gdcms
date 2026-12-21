import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { NumberingCounter } from './numbering-counter.entity/numbering-counter.entity';

const CASE_SCOPE = 'case';
const CASE_FILE_SCOPE = 'case_file';
const DOCUMENT_SCOPE = 'document';
const GLOBAL_OWNER_ID = 0;

export interface CaseNumberAllocation {
  numbering_year: number;
  sequence_no: number;
  case_number: string;
}

export interface CaseFileNumberAllocation {
  sequence_no: number;
  file_number: string;
}

export interface DocumentNumberAllocation {
  numbering_year: number;
  sequence_no: number;
  document_number: string;
}

/**
 * Allocates monotonically increasing business numbers.
 *
 * The counter increment is committed in its own transaction. If a later Case
 * or Case File write fails and rolls back, the reserved number is skipped (and
 * therefore never reused) rather than returned to the pool.
 *
 * F29: counter rows are reserve-only at the application layer. This service
 * deliberately exposes no reset, reseed, rewind, truncate, or delete method;
 * the only write is the lock-then-increment inside {@link reserve}. The
 * migration-owned initialization uses GREATEST()/ON DUPLICATE KEY UPDATE, and
 * `down()` is a no-op, so ordinary application operations can neither rewind a
 * counter nor free a previously issued number. Gaps are intentional.
 */
@Injectable()
export class NumberingService {
  constructor(
    /**
     * Registered for TypeORM/DI completeness only. All counter access is done
     * through the transaction-scoped manager in `reserve`; this repository is
     * never used for reset or delete operations (see F29 note above).
     */
    @InjectRepository(NumberingCounter)
    private readonly counterRepository: Repository<NumberingCounter>,
    private readonly dataSource: DataSource,
  ) {}

  async nextCaseNumber(at: Date = new Date()): Promise<CaseNumberAllocation> {
    const year = at.getUTCFullYear();
    const sequenceNo = await this.reserve(CASE_SCOPE, year, GLOBAL_OWNER_ID);

    return {
      numbering_year: year,
      sequence_no: sequenceNo,
      case_number: `GDCMS/${year}/${this.pad(sequenceNo, 6)}`,
    };
  }

  async nextCaseFileNumber(
    caseNumberingYear: number,
    caseSequenceNo: number,
  ): Promise<CaseFileNumberAllocation> {
    const sequenceNo = await this.reserve(
      CASE_FILE_SCOPE,
      caseNumberingYear,
      caseSequenceNo,
    );

    return {
      sequence_no: sequenceNo,
      file_number: `GDCMS/${caseNumberingYear}/${this.pad(
        caseSequenceNo,
        6,
      )}/${this.pad(sequenceNo, 2)}`,
    };
  }

  async nextDocumentNumber(
    at: Date = new Date(),
  ): Promise<DocumentNumberAllocation> {
    const year = at.getUTCFullYear();
    const sequenceNo = await this.reserve(DOCUMENT_SCOPE, year, GLOBAL_OWNER_ID);

    return {
      numbering_year: year,
      sequence_no: sequenceNo,
      document_number: `GDCMS-DOC/${year}/${this.pad(sequenceNo, 6)}`,
    };
  }

  /**
   * Lock the counter row, hand out its current value, then persist the next
   * value before the lock is released. The first-insert path uses INSERT
   * IGNORE and re-reads under lock when a concurrent creator wins the race.
   */
  private async reserve(
    scope: string,
    year: number,
    ownerId: number,
  ): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(NumberingCounter);

      const existing = await this.lockCounter(repository, scope, year, ownerId);
      if (existing) {
        return this.consume(repository, existing);
      }

      // INSERT IGNORE is race-safe: either this transaction creates the row
      // with next_value 1, or a concurrent creator already did. Re-reading
      // under the lock handles both outcomes uniformly.
      await repository
        .createQueryBuilder()
        .insert()
        .into(NumberingCounter)
        .values({
          scope,
          year,
          owner_id: ownerId,
          next_value: 1,
        })
        .orIgnore()
        .execute();

      const counter = await this.lockCounter(repository, scope, year, ownerId);
      if (!counter) {
        throw new InternalServerErrorException(
          'Unable to reserve a Case Management sequence number.',
        );
      }

      return this.consume(repository, counter);
    });
  }

  private async lockCounter(
    repository: Repository<NumberingCounter>,
    scope: string,
    year: number,
    ownerId: number,
  ): Promise<NumberingCounter | undefined> {
    return repository
      .createQueryBuilder('counter')
      .setLock('pessimistic_write')
      .where('counter.scope = :scope', { scope })
      .andWhere('counter.year = :year', { year })
      .andWhere('counter.owner_id = :ownerId', { ownerId })
      .getOne();
  }

  private async consume(
    repository: Repository<NumberingCounter>,
    counter: NumberingCounter,
  ): Promise<number> {
    const sequenceNo = counter.next_value;
    counter.next_value = sequenceNo + 1;
    await repository.save(counter);
    return sequenceNo;
  }

  private pad(value: number, width: number): string {
    return String(value).padStart(width, '0');
  }
}
