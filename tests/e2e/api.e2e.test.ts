// Testes E2E HTTP. Equivalente a test/e2e/api_e2e_test.go.
//
// Usa Fastify `.inject()` em vez de subir TCP — é o equivalente Node ao
// httptest.NewServer do Go: mesma stack HTTP, só o transporte é simulado.

import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/infra/http/server.js';
import { startPostgres, stopPostgres, type PostgresFixture } from '../helpers/postgres.js';

const SHORT_SLEEP = '0.2';

interface ServerCtx {
  fixture: PostgresFixture;
  app: FastifyInstance;
}

async function newServer(sleep = SHORT_SLEEP): Promise<ServerCtx> {
  process.env.QUERY_SLEEP_SECONDS = sleep;
  const fixture = await startPostgres();
  const app = await buildApp({ pool: fixture.pool, logger: false });
  await app.ready();
  return { fixture, app };
}

async function closeServer(ctx: ServerCtx): Promise<void> {
  await ctx.app.close();
  await stopPostgres(ctx.fixture);
}

describe('GET /health', () => {
  let ctx: ServerCtx;
  beforeAll(async () => { ctx = await newServer(); }, 120_000);
  afterAll(async () => { await closeServer(ctx); });

  test('retorna 200 com status=ok e uptime preenchido', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { status: string; uptime: string };
    expect(body.status).toBe('ok');
    expect(body.uptime).toMatch(/\d+(s|m|h)/);
  });
});

describe('GET /sync e /parallel', () => {
  let ctx: ServerCtx;
  beforeAll(async () => { ctx = await newServer(); }, 120_000);
  afterAll(async () => { await closeServer(ctx); });

  type Case = {
    name: string;
    path: '/sync' | '/parallel';
    mode: 'sequential' | 'parallel';
    minTotalMs: number;
    maxTotalMs: number;
  };

  test.each<Case>([
    {
      name: '✅ /sync roda 3 queries em série',
      path: '/sync',
      mode: 'sequential',
      minTotalMs: 500,
      maxTotalMs: 30_000,
    },
    {
      name: '✅ /parallel sobrepõe 3 queries via Promise.all',
      path: '/parallel',
      mode: 'parallel',
      minTotalMs: 150,
      maxTotalMs: 30_000,
    },
  ])('$name', async ({ path, mode, minTotalMs, maxTotalMs }) => {
    const res = await ctx.app.inject({ method: 'GET', url: path });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      mode: string;
      totalMs: number;
      results: { name: string }[];
    };
    expect(body.mode).toBe(mode);
    expect(body.results).toHaveLength(3);
    expect(body.results.map((r) => r.name)).toEqual(['users', 'orders', 'products']);
    expect(body.totalMs).toBeGreaterThanOrEqual(minTotalMs);
    expect(body.totalMs).toBeLessThanOrEqual(maxTotalMs);
  });
});

describe('CORS', () => {
  let ctx: ServerCtx;
  beforeAll(async () => { ctx = await newServer(); }, 120_000);
  afterAll(async () => { await closeServer(ctx); });

  test.each([
    { name: '✅ localhost permitido', origin: 'http://localhost:5173', allow: true },
    { name: '✅ 127.0.0.1 permitido', origin: 'http://127.0.0.1:3000', allow: true },
    { name: '✅ VPN 10.77.0.14 permitido', origin: 'http://10.77.0.14:5173', allow: true },
    { name: '❌ origem externa rejeitada', origin: 'http://evil.example.com', allow: false },
  ])('$name', async ({ origin, allow }) => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/health',
      headers: { Origin: origin },
    });
    const got = res.headers['access-control-allow-origin'];
    if (allow) {
      // Fastify CORS reflete a origem aceita
      expect(got).toBe(origin);
    } else {
      expect(got).toBeUndefined();
    }
  });
});

describe('Promise.all é mais rápido que await em loop (E2E)', () => {
  let ctx: ServerCtx;
  beforeAll(async () => { ctx = await newServer('1'); }, 120_000);
  afterAll(async () => { await closeServer(ctx); });

  test('speedup ≥ 1.25x', async () => {
    const seq = (await ctx.app.inject({ method: 'GET', url: '/sync' })).json() as {
      totalMs: number;
    };
    const par = (await ctx.app.inject({ method: 'GET', url: '/parallel' })).json() as {
      totalMs: number;
    };
    const speedup = seq.totalMs / par.totalMs;
    console.log(
      `sequential=${seq.totalMs}ms parallel=${par.totalMs}ms speedup=${speedup.toFixed(2)}x`,
    );
    expect(speedup).toBeGreaterThanOrEqual(1.25);
  });
});
