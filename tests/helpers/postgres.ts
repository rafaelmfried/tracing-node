// Helper compartilhado para subir Postgres real via @testcontainers/postgresql
// e devolver um pool pg conectado a ele. Equivalente ao pkg/testutil/postgres.go.

import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool } from 'pg';
import type { PgPool } from '../../src/infra/db/postgres.js';

export interface PostgresFixture {
  container: StartedPostgreSqlContainer;
  pool: PgPool;
  connectionString: string;
}

export async function startPostgres(): Promise<PostgresFixture> {
  const container = await new PostgreSqlContainer('postgres:18-alpine')
    .withDatabase('tracing')
    .withUsername('tracing')
    .withPassword('tracing')
    .withStartupTimeout(60_000)
    .start();

  const connectionString = container.getConnectionUri();
  const pool = new Pool({ connectionString, max: 10 });

  // Sanity check.
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
  } finally {
    client.release();
  }

  return { container, pool, connectionString };
}

export async function stopPostgres(fixture: PostgresFixture): Promise<void> {
  await fixture.pool.end();
  await fixture.container.stop({ timeout: 15_000 });
}
