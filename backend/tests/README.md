# Backend tests

```
tests/
├── helpers/        the harness: database, factories, signed-in agents
├── lib/            pure units — no database, no HTTP
├── services/       business rules, against a real Postgres
└── controllers/    whole HTTP requests, through the real Express app
```

**Vitest + Supertest.** Vitest runs the TypeScript sources directly under the
same ESM/NodeNext setup as the app; Supertest drives the real `createApp()`
in-process, so a controller test goes through routing, zod validation,
`requireAuth`, `requireRole` and the single error handler — the layers where a
400 quietly becomes a 500.

## Running

```bash
npm run test -w backend          # once
npm run test:watch -w backend    # re-run on change
npm run test:prepare -w backend  # create + migrate aether_test (first run, and after a new migration)
npm test -w backend -- tests/services/stopService.test.ts   # one file
npm test -w backend -- -t 'served in order'                 # one name
```

## The database

Tests run against **`aether_test`**, never the development database. Three
things enforce that, because a suite that truncates every table is one typo
away from destroying real data:

1. `vitest.config.ts` sets `DB_NAME=aether_test` for the test environment.
   `env.ts` loads `.env` *without* `override`, so what the config sets wins.
2. `connectTestDatabase()` refuses to run unless the name ends in `_test`.
3. Each test **file** truncates every table in `beforeAll`, so no file inherits
   another's rows.

Files run one at a time (`fileParallelism: false`) because they share one
Postgres.

The chain credentials are blanked too, so no test can reach Sepolia —
`BLOCKCHAIN_ENABLED=false` alone is not enough, because `buildRegistry()` gates
on the presence of credentials rather than on that flag.

## How a test is built

**Arrange with factories, act through the real code.** `helpers/factories.ts`
writes rows directly through the models; it never arranges state by calling the
service under test, which would make a test fail for two reasons at once.

**Every test makes its own tenant.** `createTenant()` returns a company with one
user per MVP role. Because all operational data is company-scoped, two tests
cannot see each other's rows — the same property the application relies on — so
the suite needs no truncation between tests and no ordering.

```ts
const { company, dispatcher, viewer } = await createTenant();
const agent = await signIn(app, dispatcher.email);
```

## What a test asserts

Both directions, always:

- **The success case**: the operation is allowed and does exactly what it should.
- **The failure case**: the operation is refused, **with the right status**, and
  leaves the data unchanged.

A refusal's status code carries meaning here and is asserted exactly:

| Status | Means |
| --- | --- |
| `400` | the request's shape is wrong (zod) |
| `401` | not signed in |
| `403` | signed in, role not permitted |
| `404` | missing **or another tenant's** — never 403, which would confirm it exists |
| `409` | a business rule said no: an illegal transition, an assignment clash, a duplicate |

`tenantIsolation.test.ts` sweeps every tenant-scoped endpoint rather than
trusting each resource's own suite to have remembered. A cross-tenant leak is
the worst defect this application can ship, so it gets a file of its own.

## Adding tests for a new feature

1. Pure rules → `tests/lib/`, with no database.
2. Service rules → `tests/services/<serviceName>.test.ts`.
3. Endpoints → `tests/controllers/<resource>.test.ts`.
4. Add the new endpoints to the sweeps in `tenantIsolation.test.ts`.
5. Write the failing case first: a rule with no test proving it *refuses* is a
   rule that can be deleted without anything turning red.
