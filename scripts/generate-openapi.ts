// scripts/generate-openapi.ts — gera docs/swagger.json e docs/swagger.yaml
// a partir do schema declarativo do Fastify, sem precisar subir um Postgres.
//
// Equivalente ao `swag init -o docs/` do tracing-go: roda offline, commitamos
// o resultado para que o spec esteja sempre em dia no controle de versão.
//
// Uso: pnpm openapi  →  scripts no package.json roda este arquivo via tsx.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import swagger from '@fastify/swagger';
import { registerRoutes } from '../src/infra/http/routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const docsDir = resolve(__dirname, '..', 'docs');

const app = Fastify({ logger: false });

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

// Pool nulo: routes.ts NÃO chama nada do pool durante o registro — só usa em
// runtime dentro dos handlers. Para gerar o spec, isso basta.
await registerRoutes(app, {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pool: null as any,
  startedAt: Date.now(),
});

await app.ready();

const json = app.swagger();
const yaml = app.swagger({ yaml: true });

await mkdir(docsDir, { recursive: true });
await writeFile(resolve(docsDir, 'swagger.json'), JSON.stringify(json, null, 2) + '\n');
await writeFile(resolve(docsDir, 'swagger.yaml'), yaml);

console.log(`OpenAPI specs gerados em ${docsDir}/`);
console.log(`  - swagger.json (${(JSON.stringify(json).length / 1024).toFixed(1)} KB)`);
console.log(`  - swagger.yaml`);

await app.close();
