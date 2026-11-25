import { NumberingCounterInitialization1795430000000 } from '../migrations/1795430000000-NumberingCounterInitialization';

interface CaseRow {
  id: number;
  numbering_year: number;
  sequence_no: number;
}

interface CaseFileRow {
  id: number;
  case_id: number;
  sequence_no: number;
  file_number: string;
  file_reference: string;
}

interface CounterRow {
  scope: string;
  year: number;
  owner_id: number;
  next_value: number;
}

function canonical(caseSequence: number, fileSequence: number): string {
  return `GDCMS/2025/${String(caseSequence).padStart(6, '0')}/${String(
    fileSequence,
  ).padStart(2, '0')}`;
}

/** In-memory QueryRunner that understands only the tags used by the migration. */
class FakeQueryRunner {
  readonly queries: Array<{ sql: string; params: any[] }> = [];
  readonly tables = new Set(['cases', 'case_files', 'numbering_counters']);
  readonly columns: Record<string, Set<string>> = {
    cases: new Set(['id', 'numbering_year', 'sequence_no']),
    case_files: new Set([
      'id',
      'case_id',
      'sequence_no',
      'file_number',
      'file_reference',
    ]),
    numbering_counters: new Set(['scope', 'year', 'owner_id', 'next_value']),
  };
  cases: CaseRow[] = [];
  caseFiles: CaseFileRow[] = [];
  counters: CounterRow[] = [];

  async query(sql: string, params: any[] = []): Promise<any[]> {
    this.queries.push({ sql, params });

    if (sql.includes('guard:table')) {
      return [{ count: this.tables.has(params[0]) ? 1 : 0 }];
    }
    if (sql.includes('guard:columns')) {
      const [table, ...requested] = params;
      const present = this.columns[table] ?? new Set<string>();
      return [
        { count: requested.filter((column) => present.has(column)).length },
      ];
    }
    if (sql.includes('H1:cases-duplicates')) {
      return this.duplicateCases();
    }
    if (sql.includes('H1:case-files-duplicates')) {
      return this.duplicateCaseFiles();
    }
    if (sql.includes('H2:canonical-invalid-count')) {
      return [{ count: this.invalidCanonicalRows().length }];
    }
    if (sql.includes('H2:canonical-invalid-ids')) {
      return this.invalidCanonicalRows().map((row) => ({ id: row.id }));
    }
    if (sql.includes('H2:canonical-file-number-collisions')) {
      return this.collisions('file_number');
    }
    if (sql.includes('H2:canonical-file-reference-collisions')) {
      return this.collisions('file_reference');
    }
    if (sql.includes('B1:case-max')) {
      const maxByYear = new Map<number, number>();
      for (const row of this.cases) {
        if (row.numbering_year == null || row.sequence_no == null) {
          continue;
        }
        maxByYear.set(
          row.numbering_year,
          Math.max(maxByYear.get(row.numbering_year) ?? 0, row.sequence_no),
        );
      }
      return Array.from(maxByYear, ([year, max_sequence]) => ({
        year,
        max_sequence,
      }));
    }
    if (sql.includes('B1:case-file-max')) {
      const caseById = new Map(this.cases.map((row) => [row.id, row]));
      const grouped = new Map<
        string,
        { year: number; owner_id: number; max_sequence: number }
      >();
      for (const file of this.caseFiles) {
        const parent = caseById.get(file.case_id);
        if (
          !parent ||
          parent.numbering_year == null ||
          parent.sequence_no == null ||
          file.sequence_no == null
        ) {
          continue;
        }
        const key = `${parent.numbering_year}|${parent.sequence_no}`;
        const current = grouped.get(key) ?? {
          year: parent.numbering_year,
          owner_id: parent.sequence_no,
          max_sequence: 0,
        };
        current.max_sequence = Math.max(current.max_sequence, file.sequence_no);
        grouped.set(key, current);
      }
      return Array.from(grouped.values());
    }
    if (sql.includes('B1:seed-counter')) {
      const [scope, year, owner_id, next_value] = params;
      const existing = this.counters.find(
        (row) =>
          row.scope === scope && row.year === year && row.owner_id === owner_id,
      );
      if (existing) {
        // ON DUPLICATE KEY UPDATE next_value = GREATEST(next_value, incoming).
        existing.next_value = Math.max(existing.next_value, next_value);
      } else {
        this.counters.push({ scope, year, owner_id, next_value });
      }
      return [];
    }

    throw new Error(`Unexpected SQL in fake runner: ${sql}`);
  }

  private duplicateCases(): any[] {
    const groups = new Map<string, CaseRow[]>();
    for (const row of this.cases) {
      const key = `${row.numbering_year}|${row.sequence_no}`;
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return Array.from(groups.values())
      .filter((rows) => rows.length > 1)
      .flat()
      .sort((left, right) => left.id - right.id)
      .map((row) => ({
        id: row.id,
        numbering_year: row.numbering_year,
        sequence_no: row.sequence_no,
      }));
  }

  private duplicateCaseFiles(): any[] {
    const groups = new Map<string, CaseFileRow[]>();
    for (const row of this.caseFiles) {
      const key = `${row.case_id}|${row.sequence_no}`;
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return Array.from(groups.values())
      .filter((rows) => rows.length > 1)
      .flat()
      .sort((left, right) => left.id - right.id)
      .map((row) => ({
        id: row.id,
        case_id: row.case_id,
        sequence_no: row.sequence_no,
      }));
  }

  private invalidCanonicalRows(): CaseFileRow[] {
    const pattern = /^GDCMS\/\d{4}\/\d{6}\/\d{2}$/;
    return this.caseFiles.filter(
      (row) =>
        !row.file_number ||
        !pattern.test(row.file_number) ||
        !row.file_reference ||
        !pattern.test(row.file_reference) ||
        row.file_number !== row.file_reference,
    );
  }

  private collisions(field: 'file_number' | 'file_reference'): any[] {
    const groups = new Map<string, CaseFileRow[]>();
    for (const row of this.caseFiles) {
      const value = String(row[field]);
      groups.set(value, [...(groups.get(value) ?? []), row]);
    }
    return Array.from(groups.entries())
      .filter(([, rows]) => rows.length > 1)
      .map(([value, rows]) => ({
        value,
        count: rows.length,
        ids: rows
          .map((row) => row.id)
          .sort((left, right) => left - right)
          .join(','),
      }));
  }
}

describe('NumberingCounterInitialization migration (B1 / H1 / H2)', () => {
  const migration = new NumberingCounterInitialization1795430000000();
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('seeds case counters from existing cases when counters are empty', async () => {
    const runner = new FakeQueryRunner();
    runner.cases = [
      { id: 1, numbering_year: 2025, sequence_no: 1 },
      { id: 2, numbering_year: 2025, sequence_no: 4 },
      { id: 3, numbering_year: 2026, sequence_no: 2 },
    ];

    await migration.up(runner as any);

    expect(runner.counters).toEqual([
      { scope: 'case', year: 2025, owner_id: 0, next_value: 5 },
      { scope: 'case', year: 2026, owner_id: 0, next_value: 3 },
    ]);
    const maxSql = runner.queries.find((entry) =>
      entry.sql.includes('B1:case-max'),
    ).sql;
    const seedSql = runner.queries.find((entry) =>
      entry.sql.includes('B1:seed-counter'),
    ).sql;
    expect(maxSql).toContain('MAX(`sequence_no`)');
    expect(seedSql).toContain('ON DUPLICATE KEY UPDATE');
    expect(seedSql).toContain('GREATEST');

    const firstPreflight = runner.queries.findIndex((entry) =>
      entry.sql.includes('H1:'),
    );
    const firstSeed = runner.queries.findIndex((entry) =>
      entry.sql.includes('B1:seed-counter'),
    );
    expect(firstPreflight).toBeGreaterThan(-1);
    expect(firstPreflight).toBeLessThan(firstSeed);
  });

  it('seeds case-file counters per (year, parent case sequence)', async () => {
    const runner = new FakeQueryRunner();
    runner.cases = [
      { id: 10, numbering_year: 2025, sequence_no: 7 },
      { id: 11, numbering_year: 2025, sequence_no: 8 },
    ];
    runner.caseFiles = [
      {
        id: 1,
        case_id: 10,
        sequence_no: 1,
        file_number: canonical(7, 1),
        file_reference: canonical(7, 1),
      },
      {
        id: 2,
        case_id: 10,
        sequence_no: 2,
        file_number: canonical(7, 2),
        file_reference: canonical(7, 2),
      },
      {
        id: 3,
        case_id: 10,
        sequence_no: 5,
        file_number: canonical(7, 5),
        file_reference: canonical(7, 5),
      },
      {
        id: 4,
        case_id: 11,
        sequence_no: 1,
        file_number: canonical(8, 1),
        file_reference: canonical(8, 1),
      },
    ];

    await migration.up(runner as any);

    expect(runner.counters).toEqual([
      { scope: 'case', year: 2025, owner_id: 0, next_value: 9 },
      { scope: 'case_file', year: 2025, owner_id: 7, next_value: 6 },
      { scope: 'case_file', year: 2025, owner_id: 8, next_value: 2 },
    ]);
  });

  it('never lowers an existing counter and raises a stale one to max + 1', async () => {
    const runner = new FakeQueryRunner();
    runner.counters = [
      { scope: 'case', year: 2025, owner_id: 0, next_value: 100 },
      { scope: 'case', year: 2026, owner_id: 0, next_value: 2 },
    ];
    runner.cases = [
      { id: 1, numbering_year: 2025, sequence_no: 3 },
      { id: 2, numbering_year: 2026, sequence_no: 5 },
    ];

    await migration.up(runner as any);

    expect(runner.counters).toEqual([
      { scope: 'case', year: 2025, owner_id: 0, next_value: 100 },
      { scope: 'case', year: 2026, owner_id: 0, next_value: 6 },
    ]);
    const seedSql = runner.queries.find((entry) =>
      entry.sql.includes('B1:seed-counter'),
    ).sql;
    expect(seedSql).toContain('GREATEST(`next_value`, VALUES(`next_value`))');
  });

  it('is idempotent when re-run against the same historical rows', async () => {
    const runner = new FakeQueryRunner();
    runner.cases = [
      { id: 1, numbering_year: 2025, sequence_no: 2 },
      { id: 2, numbering_year: 2026, sequence_no: 9 },
    ];
    runner.caseFiles = [
      {
        id: 1,
        case_id: 1,
        sequence_no: 3,
        file_number: canonical(2, 3),
        file_reference: canonical(2, 3),
      },
    ];

    await migration.up(runner as any);
    const afterFirstRun = JSON.parse(JSON.stringify(runner.counters));
    const seedsAfterFirstRun = runner.queries.filter((entry) =>
      entry.sql.includes('B1:seed-counter'),
    ).length;

    await migration.up(runner as any);

    expect(runner.counters).toEqual(afterFirstRun);
    expect(
      runner.queries.filter((entry) => entry.sql.includes('B1:seed-counter'))
        .length,
    ).toBe(seedsAfterFirstRun * 2);
  });

  it('aborts before seeding when cases share (year, sequence) and lists IDs', async () => {
    const runner = new FakeQueryRunner();
    runner.cases = [
      { id: 3, numbering_year: 2025, sequence_no: 1 },
      { id: 4, numbering_year: 2025, sequence_no: 1 },
      { id: 5, numbering_year: 2025, sequence_no: 2 },
    ];

    let error: Error | undefined;
    try {
      await migration.up(runner as any);
    } catch (caught) {
      error = caught as Error;
    }

    expect(error).toBeDefined();
    expect(error.message).toContain(
      'duplicate (numbering_year, sequence_no) in `cases`',
    );
    expect(error.message).toContain('id=3');
    expect(error.message).toContain('id=4');
    expect(error.message).not.toContain('id=5');
    expect(runner.queries.some((entry) => entry.sql.includes('B1:'))).toBe(
      false,
    );
    expect(runner.counters).toEqual([]);
  });

  it('aborts before seeding when case files share (case_id, sequence) and lists IDs', async () => {
    const runner = new FakeQueryRunner();
    runner.cases = [{ id: 10, numbering_year: 2025, sequence_no: 1 }];
    runner.caseFiles = [
      {
        id: 8,
        case_id: 10,
        sequence_no: 1,
        file_number: canonical(1, 1),
        file_reference: canonical(1, 1),
      },
      {
        id: 9,
        case_id: 10,
        sequence_no: 1,
        file_number: canonical(1, 1),
        file_reference: canonical(1, 1),
      },
    ];

    let error: Error | undefined;
    try {
      await migration.up(runner as any);
    } catch (caught) {
      error = caught as Error;
    }

    expect(error).toBeDefined();
    expect(error.message).toContain(
      'duplicate (case_id, sequence_no) in `case_files`',
    );
    expect(error.message).toContain('id=8');
    expect(error.message).toContain('id=9');
    expect(runner.queries.some((entry) => entry.sql.includes('B1:'))).toBe(
      false,
    );
    expect(runner.counters).toEqual([]);
  });

  it('reports legacy invalid/colliding Case File numbers without changing them', async () => {
    const runner = new FakeQueryRunner();
    runner.cases = [{ id: 10, numbering_year: 2025, sequence_no: 1 }];
    runner.caseFiles = [
      {
        id: 1,
        case_id: 10,
        sequence_no: 1,
        file_number: 'LEGACY-A',
        file_reference: 'LEGACY-A',
      },
      {
        id: 2,
        case_id: 10,
        sequence_no: 2,
        file_number: 'LEGACY-A',
        file_reference: 'LEGACY-A',
      },
    ];
    const before = JSON.parse(JSON.stringify(runner.caseFiles));

    await migration.up(runner as any);

    const messages = warn.mock.calls.map((call) => String(call[0])).join(' | ');
    expect(messages).toContain('[H2][non-destructive]');
    expect(messages).toContain('1, 2');
    expect(messages).toContain('LEGACY-A');
    expect(runner.caseFiles).toEqual(before);
    expect(runner.counters).toEqual([
      { scope: 'case', year: 2025, owner_id: 0, next_value: 2 },
      { scope: 'case_file', year: 2025, owner_id: 1, next_value: 3 },
    ]);
    expect(
      runner.queries.some((entry) =>
        /^\s*(UPDATE|DELETE|DROP)\s/i.test(entry.sql),
      ),
    ).toBe(false);
  });

  it('skips seeding safely when tables or required columns are missing', async () => {
    const withoutCasesTable = new FakeQueryRunner();
    withoutCasesTable.tables.delete('cases');
    await migration.up(withoutCasesTable as any);
    expect(
      withoutCasesTable.queries.some((entry) =>
        entry.sql.includes('B1:seed-counter'),
      ),
    ).toBe(false);

    const withoutNextValue = new FakeQueryRunner();
    withoutNextValue.columns.numbering_counters.delete('next_value');
    await migration.up(withoutNextValue as any);
    expect(
      withoutNextValue.queries.some((entry) =>
        entry.sql.includes('B1:seed-counter'),
      ),
    ).toBe(false);
  });

  it('does not touch counters on rollback because down is a no-op', async () => {
    const runner = new FakeQueryRunner();
    runner.counters = [
      { scope: 'case', year: 2025, owner_id: 0, next_value: 42 },
    ];

    await migration.down(runner as any);

    expect(runner.counters).toEqual([
      { scope: 'case', year: 2025, owner_id: 0, next_value: 42 },
    ]);
    expect(runner.queries).toEqual([]);
  });
});
