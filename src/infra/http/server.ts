// Builder do servidor Fastify. Mantém o `server.ts` (entry) magro e permite
// que os testes E2E reutilizem a mesma fábrica sem subir TCP de verdade
// (Fastify tem `.inject()` para isso).

import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUI from '@fastify/swagger-ui';
import { registerRoutes } from './routes.js';
import type { PgPool } from '../db/postgres.js';

export interface BuildAppOptions {
  pool: PgPool;
  /** epoch ms do início do processo, exposto em /health.uptime. */
  startedAt?: number;
  /** Origens extras permitidas via CORS, além dos defaults locais e da VPN. */
  extraOrigins?: string[];
  /** Se true (default em produção), Fastify usa logger interno. */
  logger?: boolean;
}

const DEFAULT_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|10\.77\.0\.14)(:\d+)?$/;

export async function buildApp(opts: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ?? false });

  const envExtra = (process.env.CORS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const extra = new Set([...(opts.extraOrigins ?? []), ...envExtra]);

  await app.register(cors, {
    origin(origin, cb) {
      // Sem header Origin (ex.: requisição server-to-server, curl) → libera.
      if (!origin) return cb(null, true);
      if (extra.has(origin) || DEFAULT_ORIGIN_REGEX.test(origin)) {
        return cb(null, true);
      }
      cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Origin',
      'Content-Type',
      'Accept',
      'Authorization',
      'X-Requested-With',
      'traceparent',
      'tracestate',
      'baggage',
    ],
    exposedHeaders: ['Content-Length', 'traceparent'],
    maxAge: 12 * 60 * 60,
  });

  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'Tracing API (Node)',
        version: '1.0',
        description:
          'API educacional comparando queries sequenciais (await em loop) vs paralelas (Promise.all), instrumentada com OpenTelemetry. Equivalente Node do tracing-go.',
        contact: {
          name: 'Rafael Friederick',
          url: 'https://unnamed-lab.com',
        },
        license: { name: 'MIT' },
      },
    },
  });

  // Padrão idêntico ao tracing-go (swaggo/swag + gin-swagger):
  //   - UI:        /swagger/index.html
  //   - JSON:      /swagger/doc.json    (alias do Fastify default /swagger/json)
  //   - YAML:      /swagger/doc.yaml
  // A raiz `/` redireciona para a UI.
  await app.register(swaggerUI, {
    routePrefix: '/swagger',
    uiConfig: { docExpansion: 'list', deepLinking: true },
    staticCSP: true,
  });

  app.get('/swagger/doc.json', async (_req, reply) => {
    reply.type('application/json').send(app.swagger());
  });
  app.get('/swagger/doc.yaml', async (_req, reply) => {
    reply.type('application/yaml').send(app.swagger({ yaml: true }));
  });

  app.get('/', async (_req, reply) => {
    reply.redirect('/swagger/index.html', 302);
  });

  await registerRoutes(app, {
    pool: opts.pool,
    startedAt: opts.startedAt ?? Date.now(),
  });

  return app;
}
