// Entry point do servidor. Equivalente a cmd/api/main.go.
//
// IMPORTANTE: o tracer é inicializado ANTES de qualquer outro import que use
// auto-instrumentation (pg, fastify, http). É por isso que a importação do
// tracer fica no topo absoluto e o resto entra por dynamic import depois.

import { initTracer, shutdownTracer } from './infra/observability/tracing.js';

initTracer();

const startedAt = Date.now();
const port = Number.parseInt(process.env.PORT ?? '8090', 10);
const host = process.env.HOST ?? '0.0.0.0';

const { createPool, pingPool } = await import('./infra/db/postgres.js');
const { buildApp } = await import('./infra/http/server.js');

const pool = createPool();

try {
  await pingPool(pool);
} catch (err) {
  console.error('init db: ping failed:', err);
  process.exit(1);
}

const app = await buildApp({ pool, startedAt, logger: true });

try {
  await app.listen({ port, host });
  console.log(`listening on :${port}`);
} catch (err) {
  console.error('failed to start server:', err);
  process.exit(1);
}

const shutdown = async (signal: NodeJS.Signals) => {
  console.log(`received ${signal}, shutting down...`);
  try {
    await app.close();
    await pool.end();
    await shutdownTracer();
  } catch (err) {
    console.error('shutdown error:', err);
  }
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
