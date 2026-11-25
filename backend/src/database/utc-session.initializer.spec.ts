import { InternalServerErrorException } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { UtcSessionInitializer } from './utc-session.initializer';

describe('UtcSessionInitializer', () => {
  const expectedSql = "SET time_zone = '+00:00'";

  function buildDataSource(
    pool: unknown,
    queryResult: Promise<unknown> = Promise.resolve(),
  ) {
    const query = jest.fn().mockReturnValue(queryResult);
    const dataSource = {
      driver: { pool },
      query,
    } as unknown as DataSource;
    return { dataSource, query };
  }

  it('pins the current session and each new pooled connection to UTC', async () => {
    const listenerRegister = jest.fn();
    const { dataSource, query } = buildDataSource({
      on: listenerRegister,
    });
    const initializer = new UtcSessionInitializer(dataSource);

    await initializer.onModuleInit();

    expect(query).toHaveBeenCalledWith(expectedSql);
    expect(listenerRegister).toHaveBeenCalledWith(
      'connection',
      expect.any(Function),
    );

    const connectionListener = listenerRegister.mock.calls[0][1];
    const connectionQuery = jest.fn(
      (sql: string, callback: (error: Error | null) => void) => {
        expect(sql).toBe(expectedSql);
        callback(null);
      },
    );

    connectionListener({ query: connectionQuery });
    expect(connectionQuery).toHaveBeenCalledTimes(1);
  });

  it('fails closed when the initial UTC session statement fails', async () => {
    const { dataSource } = buildDataSource(
      undefined,
      Promise.reject(new Error('db down')),
    );
    const initializer = new UtcSessionInitializer(dataSource);

    await expect(initializer.onModuleInit()).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});
