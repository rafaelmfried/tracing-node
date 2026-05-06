// Pool de conexões Postgres. Equivalente ao internal/infra/db/postgres.go.
// Sem ORM (driver pg cru). MaxConns alto para que paralelismo no /parallel
// não seja estrangulado pelo pool — alterar para 1 e ver no trace é parte
// da demonstração da aula.

import pg from 'pg';

const { Pool } = pg;

export type PgPool = pg.Pool;

export interface PoolOptions {
  connectionString?: string;
  maxConnections?: number;
}

export function createPool(opts: PoolOptions = {}): PgPool {
  const connectionString =
    opts.connectionString ??
    process.env.DATABASE_URL ??
    'postgres://tracing:tracing@localhost:5432/tracing?sslmode=disable';

  const pool = new Pool({
    connectionString,
    max: opts.maxConnections ?? 10,
  });

  // Loga erros do pool em segundo plano (clientes ociosos que caem) — sem isso
  // o processo morre silenciosamente quando o Postgres reinicia.
  pool.on('error', (err) => {
    console.error('pg pool error:', err);
  });

  return pool;
}

export async function pingPool(pool: PgPool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
  } finally {
    client.release();
  }
}
