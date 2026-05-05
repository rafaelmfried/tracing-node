# tracing-node

> Implementação **Node.js / TypeScript** equivalente do [`tracing-go`](https://github.com/rafaelmfried/tracing-go), para a aula de tracing do [Unnamed-Lab](https://unnamed-lab.com).

**Autor:** Rafael Friederick — Unnamed-Lab.

---

## Objetivo

Mesmo material da aula, mas em Node — para mostrar que o conceito de **paralelizar I/O** é o mesmo, mudando só a primitiva:

| Linguagem | Sequencial            | Paralelo                    |
| --------- | --------------------- | --------------------------- |
| Go        | `for { runQuery() }`  | `errgroup` + goroutines     |
| Node      | `for await`           | `Promise.all([...])`        |

Duas rotas:

| Rota         | Como executa                                 | Tempo esperado     |
| ------------ | -------------------------------------------- | ------------------ |
| `GET /sync`  | `for ... of` com `await` — uma por vez       | ≈ N × `SLEEP`      |
| `GET /parallel` | `Promise.all` — todas dispara juntas         | ≈ 1 × `SLEEP`      |

O contraste no waterfall do Tempo é idêntico ao da versão Go.

---

## Status

🚧 **Scaffolding inicial.** Implementação em andamento.

Próximos passos:
1. `package.json` + `tsconfig.json`
2. Fastify (ou Express) + `pg` + `@opentelemetry/sdk-node`
3. Rotas `/health`, `/sync`, `/parallel` instrumentadas
4. Testes unitários + E2E com `@testcontainers/postgresql`
5. `Dockerfile` + integração no `compose.yaml` do monorepo

---

## Stack planejada

- Node 24+ (asdf)
- TypeScript
- Fastify (HTTP)
- `pg` (Postgres driver, sem ORM)
- `@opentelemetry/api` + `@opentelemetry/sdk-node` + `@opentelemetry/exporter-trace-otlp-http`
- Vitest + `@testcontainers/postgresql`
- pnpm

---

## Como rodar (quando pronto)

```bash
pnpm install
pnpm dev          # nodemon
# em outro terminal:
curl localhost:3001/sync
curl localhost:3001/parallel
```

---

© Rafael Friederick — Unnamed-Lab. Material livre para uso educacional, com atribuição.
