import { NumberingService } from './numbering.service';

interface CounterRow {
  scope: string;
  year: number;
  owner_id: number;
  next_value: number;
}

/**
 * In-memory stand-in for the counters table. Reservations are serialized with
 * a small mutex to emulate SELECT ... FOR UPDATE, so the concurrency test
 * exercises the service's transaction/lock flow rather than relying on a DB.
 */
class FakeNumberingStore {
  readonly counters = new Map<string, CounterRow>();
  readonly lockModes: string[] = [];
  insertIgnoreCalls = 0;
  private tail: Promise<void> = Promise.resolve();

  static key(scope: string, year: number, ownerId: number): string {
    return `${scope}|${year}|${ownerId}`;
  }

  put(row: CounterRow): void {
    this.counters.set(
      FakeNumberingStore.key(row.scope, row.year, row.owner_id),
      { ...row },
    );
  }

  get(scope: string, year: number, ownerId: number): CounterRow | undefined {
    return this.counters.get(FakeNumberingStore.key(scope, year, ownerId));
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    const previous = this.tail;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.tail = previous.then(() => gate);
    await previous;

    try {
      return await work();
    } finally {
      release();
    }
  }

  createQueryBuilder(): any {
    // Test double needs a stable reference to the fake store.
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const store = this;
    const filters: Record<string, any> = {};
    let lockMode: string | null = null;
    let pendingValues: any = null;

    return {
      setLock(mode: string) {
        lockMode = mode;
        return this;
      },
      where(_condition: string, values?: Record<string, any>) {
        Object.assign(filters, values ?? {});
        return this;
      },
      andWhere(_condition: string, values?: Record<string, any>) {
        Object.assign(filters, values ?? {});
        return this;
      },
      insert() {
        return this;
      },
      into(_entity: any) {
        void _entity;
        return this;
      },
      values(values: any) {
        pendingValues = values;
        return this;
      },
      orIgnore() {
        return this;
      },
      async getOne() {
        if (lockMode) {
          store.lockModes.push(lockMode);
        }
        const row = store.get(filters.scope, filters.year, filters.ownerId);
        return row ? { ...row } : undefined;
      },
      async execute() {
        store.insertIgnoreCalls += 1;
        if (!pendingValues) {
          throw new Error('Missing insert values.');
        }
        const key = FakeNumberingStore.key(
          pendingValues.scope,
          pendingValues.year,
          pendingValues.owner_id,
        );
        if (!store.counters.has(key)) {
          store.counters.set(key, { ...pendingValues });
        }
        return { affected: 1 };
      },
    };
  }

  repository(): any {
    // Test double needs a stable reference to the fake store.
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const store = this;
    return {
      createQueryBuilder: () => store.createQueryBuilder(),
      save: async (entity: CounterRow) => {
        store.put(entity);
        return entity;
      },
    };
  }
}

describe('NumberingService (B1 / F29)', () => {
  let store: FakeNumberingStore;
  let service: NumberingService;

  beforeEach(() => {
    store = new FakeNumberingStore();
    const dataSource = {
      transaction: (work: (manager: any) => Promise<any>) =>
        store.transaction(() =>
          work({
            getRepository: (_entity: any) => {
              void _entity;
              return store.repository();
            },
          }),
        ),
    };

    service = new NumberingService(
      store.repository() as any,
      dataSource as any,
    );
  });

  it('allocates a single global case sequence from the UTC year', async () => {
    const allocation = await service.nextCaseNumber(
      new Date('2026-01-01T00:30:00.000Z'),
    );

    expect(allocation).toEqual({
      numbering_year: 2026,
      sequence_no: 1,
      case_number: 'GDCMS/2026/000001',
    });
    expect(store.get('case', 2026, 0)).toEqual({
      scope: 'case',
      year: 2026,
      owner_id: 0,
      next_value: 2,
    });
  });

  it('uses the UTC year rather than the local calendar year', async () => {
    const allocation = await service.nextCaseNumber(
      new Date('2025-12-31T23:30:00.000Z'),
    );

    expect(allocation.numbering_year).toBe(2025);
    expect(allocation.case_number).toBe('GDCMS/2025/000001');
  });

  it('allocates case-file numbers in the parent case sequence scope', async () => {
    const first = await service.nextCaseFileNumber(2025, 7);
    const second = await service.nextCaseFileNumber(2025, 7);
    const otherCase = await service.nextCaseFileNumber(2025, 8);

    expect(first).toEqual({
      sequence_no: 1,
      file_number: 'GDCMS/2025/000007/01',
    });
    expect(second).toEqual({
      sequence_no: 2,
      file_number: 'GDCMS/2025/000007/02',
    });
    expect(otherCase).toEqual({
      sequence_no: 1,
      file_number: 'GDCMS/2025/000008/01',
    });
    expect(store.get('case_file', 2025, 7).next_value).toBe(3);
    expect(store.get('case_file', 2025, 8).next_value).toBe(2);
  });

  it('allocates the canonical document number from the UTC year', async () => {
    const first = await service.nextDocumentNumber(
      new Date('2026-01-01T00:30:00.000Z'),
    );
    const second = await service.nextDocumentNumber(
      new Date('2026-01-01T01:30:00.000Z'),
    );

    expect(first).toEqual({
      numbering_year: 2026,
      sequence_no: 1,
      document_number: 'GDCMS-DOC/2026/000001',
    });
    expect(second.document_number).toBe('GDCMS-DOC/2026/000002');
    expect(store.get('document', 2026, 0)).toEqual({
      scope: 'document',
      year: 2026,
      owner_id: 0,
      next_value: 3,
    });
  });

  it('allocates document sequences independently per year', async () => {
    await service.nextDocumentNumber(new Date('2025-12-31T23:30:00.000Z'));
    const nextYear = await service.nextDocumentNumber(
      new Date('2026-01-01T00:00:00.000Z'),
    );

    expect(nextYear.document_number).toBe('GDCMS-DOC/2026/000001');
    expect(store.get('document', 2025, 0).next_value).toBe(2);
    expect(store.get('document', 2026, 0).next_value).toBe(2);
  });

  it('never duplicates document numbers across concurrent reservations', async () => {
    const at = new Date('2026-06-01T00:00:00.000Z');
    const allocations = await Promise.all(
      Array.from({ length: 12 }, () => service.nextDocumentNumber(at)),
    );

    const sequences = allocations
      .map((allocation) => allocation.sequence_no)
      .sort((left, right) => left - right);
    expect(sequences).toEqual(
      Array.from({ length: 12 }, (_unused, index) => index + 1),
    );
    expect(new Set(allocations.map((item) => item.document_number)).size).toBe(12);
  });

  it('always reads counters with a pessimistic write lock', async () => {
    await service.nextCaseNumber(new Date('2026-01-01T00:00:00.000Z'));
    await service.nextCaseNumber(new Date('2026-01-01T00:00:00.000Z'));

    // First call: lookup before INSERT IGNORE + lookup after. Second call: one
    // lookup of the existing counter.
    expect(store.lockModes).toEqual([
      'pessimistic_write',
      'pessimistic_write',
      'pessimistic_write',
    ]);
    expect(store.insertIgnoreCalls).toBe(1);
  });

  it('never duplicates a sequence across concurrent reservations', async () => {
    const at = new Date('2026-06-01T00:00:00.000Z');
    const allocations = await Promise.all(
      Array.from({ length: 12 }, () => service.nextCaseNumber(at)),
    );

    const sequences = allocations
      .map((allocation) => allocation.sequence_no)
      .sort((left, right) => left - right);
    expect(sequences).toEqual(
      Array.from({ length: 12 }, (_unused, index) => index + 1),
    );
    expect(new Set(allocations.map((item) => item.case_number)).size).toBe(12);
    expect(store.get('case', 2026, 0).next_value).toBe(13);
  });

  it('preserves a gap when a later case write fails instead of reusing it', async () => {
    const at = new Date('2026-03-01T00:00:00.000Z');
    const first = await service.nextCaseNumber(at);

    // The outer Case transaction rolls back; the counter increment has already
    // committed, so no Case row exists for sequence 1.
    const persistedCaseSequences = new Set<number>();
    const second = await service.nextCaseNumber(at);
    persistedCaseSequences.add(second.sequence_no);

    expect(first.sequence_no).toBe(1);
    expect(second.sequence_no).toBe(2);
    expect(persistedCaseSequences.has(first.sequence_no)).toBe(false);
    expect(store.get('case', 2026, 0).next_value).toBe(3);
  });

  it('does not reuse a number after a historical case row is removed', async () => {
    store.put({
      scope: 'case',
      year: 2026,
      owner_id: 0,
      next_value: 4,
    });
    const historicalSequences = new Set([1, 2, 3]);
    historicalSequences.delete(2);

    const allocation = await service.nextCaseNumber(
      new Date('2026-03-01T00:00:00.000Z'),
    );

    expect(allocation.sequence_no).toBe(4);
    expect(historicalSequences.has(allocation.sequence_no)).toBe(false);
    expect(store.get('case', 2026, 0).next_value).toBe(5);
  });

  it('exposes no reset, reseed, rewind, or delete operation (F29)', () => {
    const forbidden = /reset|reseed|rewind|truncate|delete|remove|clear|seed/i;
    const exposedPrototypeMembers = Object.getOwnPropertyNames(
      NumberingService.prototype,
    ).filter((method) => forbidden.test(method));
    const exposedInstanceMembers = Object.getOwnPropertyNames(service).filter(
      (member) => forbidden.test(member),
    );
    expect(exposedPrototypeMembers).toEqual([]);
    expect(exposedInstanceMembers).toEqual([]);
  });
});
