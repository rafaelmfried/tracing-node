// Rotas Fastify. Equivalente a internal/infra/http/handlers.go.
// Schema OpenAPI declarativo (Fastify gera o swagger.json a partir disso —
// sem ferramenta extra como swaggo no Go).

import type { FastifyInstance } from 'fastify';
import { runParallel, runSequential } from '../../app/queries.js';
import type { ErrorResponse, HealthResponse, QueriesResponse } from '../../app/queries.js';
import type { PgPool } from '../db/postgres.js';

const QUERIES = ['users', 'orders', 'products'] as const;

const errorSchema = {
  type: 'object',
  properties: { error: { type: 'string', example: 'connection refused' } },
  required: ['error'],
} as const;

const queriesResponseSchema = {
  type: 'object',
  properties: {
    mode: { type: 'string', enum: ['sequential', 'parallel'] },
    totalMs: { type: 'integer', example: 1009 },
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'users' },
          value: { type: 'string' },
          durationMs: { type: 'integer' },
        },
        required: ['name', 'value', 'durationMs'],
      },
    },
  },
  required: ['mode', 'totalMs', 'results'],
} as const;

const healthResponseSchema = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['ok'], example: 'ok' },
    uptime: { type: 'string', example: '42h31m12s' },
  },
  required: ['status', 'uptime'],
} as const;

function formatUptime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h${minutes}m${seconds}s`;
  if (minutes > 0) return `${minutes}m${seconds}s`;
  return `${seconds}s`;
}

export interface RoutesDeps {
  pool: PgPool;
  startedAt: number;
}

export async function registerRoutes(app: FastifyInstance, deps: RoutesDeps): Promise<void> {
  const { pool, startedAt } = deps;

  app.get(
    '/health',
    {
      schema: {
        tags: ['system'],
        summary: 'Health check',
        description:
          'Retorna o status atual do serviço e o tempo desde o start do processo. ' +
          'Resposta real (Content-Type: application/json): `{"status":"ok","uptime":"42h31m12s"}`.',
        response: {
          200: healthResponseSchema,
          503: errorSchema,
        },
      },
    },
    async (): Promise<HealthResponse> => ({
      status: 'ok',
      uptime: formatUptime(Date.now() - startedAt),
    }),
  );

  app.get(
    '/sync',
    {
      schema: {
        tags: ['demo'],
        summary: 'Executa queries em sequência (await em loop)',
        description:
          'Roda 3 queries simuladas (pg_sleep) uma após a outra. Tempo total ≈ N × QUERY_SLEEP_SECONDS.',
        response: {
          200: queriesResponseSchema,
          400: errorSchema,
          500: errorSchema,
          503: errorSchema,
        },
      },
    },
    async (_req, reply): Promise<QueriesResponse | ErrorResponse> => {
      const start = performance.now();
      try {
        const results = await runSequential(pool, [...QUERIES]);
        return {
          mode: 'sequential',
          totalMs: Math.round(performance.now() - start),
          results,
        };
      } catch (err) {
        reply.code(500);
        return { error: (err as Error).message };
      }
    },
  );

  app.get(
    '/parallel',
    {
      schema: {
        tags: ['demo'],
        summary: 'Executa queries em paralelo via Promise.all',
        description:
          'Roda 3 queries simuladas (pg_sleep) concorrentemente. Tempo total ≈ 1 × QUERY_SLEEP_SECONDS.',
        response: {
          200: queriesResponseSchema,
          400: errorSchema,
          500: errorSchema,
          503: errorSchema,
        },
      },
    },
    async (_req, reply): Promise<QueriesResponse | ErrorResponse> => {
      const start = performance.now();
      try {
        const results = await runParallel(pool, [...QUERIES]);
        return {
          mode: 'parallel',
          totalMs: Math.round(performance.now() - start),
          results,
        };
      } catch (err) {
        reply.code(500);
        return { error: (err as Error).message };
      }
    },
  );
}
