// Equivalente a internal/app/queries_test.go.
//
// Padrão obrigatório do projeto: testes table-driven com Postgres real via
// testcontainers. Sem mocks de banco.

import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { runParallel, runSequential, type QueryResult } from '../../src/app/queries.js';
import { startPostgres, stopPostgres, type PostgresFixture } from '../helpers/postgres.js';

const SHORT_SLEEP = '0.2';

describe('app/queries (integração)', () => {
  let fixture: PostgresFixture;

  beforeAll(async () => {
    process.env.QUERY_SLEEP_SECONDS = SHORT_SLEEP;
    fixture = await startPostgres();
  }, 120_000);

  afterAll(async () => {
    if (fixture) await stopPostgres(fixture);
  });

  type Case = {
    name: string;
    queries: string[];
    run: () => Promise<QueryResult[]>;
    minMs: number;
    maxMs: number;
  };

  test.each<Case>([
    {
      name: '✅ Sequential preserva ordem e roda 1-a-1 (3 itens)',
      queries: ['users', 'orders', 'products'],
      run: () => runSequential(fixture.pool, ['users', 'orders', 'products']),
      minMs: 600,
      maxMs: 30_000,
    },
    {
      name: '✅ Parallel preserva ordem e sobrepõe queries (3 itens)',
      queries: ['users', 'orders', 'products'],
      run: () => runParallel(fixture.pool, ['users', 'orders', 'products']),
      minMs: 200,
      maxMs: 30_000,
    },
    {
      name: '✅ Sequential preserva ordem (4 itens)',
      queries: ['a', 'b', 'c', 'd'],
      run: () => runSequential(fixture.pool, ['a', 'b', 'c', 'd']),
      minMs: 800,
      maxMs: 30_000,
    },
    {
      name: '✅ Parallel preserva ordem (4 itens)',
      queries: ['a', 'b', 'c', 'd'],
      run: () => runParallel(fixture.pool, ['a', 'b', 'c', 'd']),
      minMs: 200,
      maxMs: 30_000,
    },
    {
      name: '✅ Sequential com lista vazia retorna []',
      queries: [],
      run: () => runSequential(fixture.pool, []),
      minMs: 0,
      maxMs: 5_000,
    },
    {
      name: '✅ Parallel com lista vazia retorna []',
      queries: [],
      run: () => runParallel(fixture.pool, []),
      minMs: 0,
      maxMs: 5_000,
    },
  ])('$name', async ({ queries, run, minMs, maxMs }) => {
    const start = performance.now();
    const results = await run();
    const elapsed = performance.now() - start;

    expect(results).toHaveLength(queries.length);
    queries.forEach((q, i) => {
      expect(results[i].name).toBe(q);
      expect(results[i].value).not.toBe('');
    });
    expect(elapsed).toBeGreaterThanOrEqual(minMs);
    expect(elapsed).toBeLessThanOrEqual(maxMs);
  });
});

describe('parallel é mais rápido que sequential', () => {
  let fixture: PostgresFixture;

  beforeAll(async () => {
    // Sleep maior só para este teste — paralelismo precisa dominar overhead.
    process.env.QUERY_SLEEP_SECONDS = '1';
    fixture = await startPostgres();
  }, 120_000);

  afterAll(async () => {
    if (fixture) await stopPostgres(fixture);
  });

  test('Promise.all reduz o tempo total em pelo menos 1.25x', async () => {
    const queries = ['users', 'orders', 'products'];

    const seqStart = performance.now();
    await runSequential(fixture.pool, queries);
    const seqMs = performance.now() - seqStart;

    const parStart = performance.now();
    await runParallel(fixture.pool, queries);
    const parMs = performance.now() - parStart;

    const speedup = seqMs / parMs;
    console.log(`sequential=${seqMs.toFixed(0)}ms parallel=${parMs.toFixed(0)}ms speedup=${speedup.toFixed(2)}x`);
    expect(speedup).toBeGreaterThanOrEqual(1.25);
  });
});
