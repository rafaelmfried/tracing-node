// Equivalente a internal/app/queries.go. Mesma demo, primitivas diferentes:
//
//   - runSequential: `for ... of` com await — uma query depois da outra.
//   - runParallel: `Promise.all` — todas disparadas juntas.
//
// Cada query simulada é um `pg_sleep` no Postgres, idêntico ao Go, para que
// o waterfall do Tempo seja comparável entre as duas implementações.

import { trace } from '@opentelemetry/api';
import type { PgPool } from '../infra/db/postgres.js';

const tracer = trace.getTracer('tracing-node/app');

export interface QueryResult {
  name: string;
  value: string;
  durationMs: number;
}

export interface QueriesResponse {
  mode: 'sequential' | 'parallel';
  totalMs: number;
  results: QueryResult[];
}

export interface ErrorResponse {
  error: string;
}

export interface HealthResponse {
  status: 'ok';
  uptime: string;
}

function sleepSeconds(): number {
  const raw = process.env.QUERY_SLEEP_SECONDS;
  if (!raw) return 1;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : 1;
}

async function runQuery(pool: PgPool, name: string): Promise<QueryResult> {
  return tracer.startActiveSpan(`query.${name}`, async (span) => {
    const secs = sleepSeconds();
    span.setAttribute('query.name', name);
    span.setAttribute('query.sleep_seconds', secs);

    const start = performance.now();
    try {
      const res = await pool.query<{ label: string }>(
        `SELECT $1::text || ' done after ' || pg_sleep($2)::text AS label`,
        [name, secs],
      );
      const value = res.rows[0]?.label ?? '';
      return {
        name,
        value,
        durationMs: Math.round(performance.now() - start),
      };
    } catch (err) {
      span.recordException(err as Error);
      throw err;
    } finally {
      span.end();
    }
  });
}

/**
 * Executa as queries em sequência: cada uma só começa depois que a anterior
 * termina. Tempo total ≈ N × QUERY_SLEEP_SECONDS.
 */
export async function runSequential(pool: PgPool, names: string[]): Promise<QueryResult[]> {
  return tracer.startActiveSpan('queries.sequential', async (span) => {
    try {
      const results: QueryResult[] = [];
      for (const name of names) {
        results.push(await runQuery(pool, name));
      }
      return results;
    } finally {
      span.end();
    }
  });
}

/**
 * Dispara as queries em paralelo via Promise.all. Tempo total ≈ max(sleep)
 * quando há conexões suficientes no pool. Equivalente a errgroup do Go.
 *
 * A ordem dos resultados acompanha a ordem dos `names` (Promise.all preserva
 * a ordem do array de entrada, não a ordem de conclusão).
 */
export async function runParallel(pool: PgPool, names: string[]): Promise<QueryResult[]> {
  return tracer.startActiveSpan('queries.parallel', async (span) => {
    try {
      return await Promise.all(names.map((name) => runQuery(pool, name)));
    } finally {
      span.end();
    }
  });
}
