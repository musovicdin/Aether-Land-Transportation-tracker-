# Aether

Multi-tenant SaaS **Transportation Management System (TMS)**. The platform
provider operates the software; each customer company manages its own vehicles,
drivers, transports, routes, stops, loading/unloading operations, and
transport tracking.

**[`docs/PRD.md`](docs/PRD.md) is the authoritative product scope.**

Three modules: **Dashboard** (KPIs, live fleet map, active transports, delays) ·
**Transportation & Shipments** (transports, fleet, locations, routes, stops,
cargo operations) · **Tracking & Reports** (status, event history, seven
reports), plus **Settings** (company profile, users & permissions).

Transport updates are **recorded by people**, not by telematics: a dispatcher
from the office app, or the assigned driver from their phone. Route
optimization and advanced analytics remain later phases — the architecture
stays ready for them without being built for them yet.

Two capabilities sit **alongside** the TMS rather than inside it, and both are
**off by default**: a [blockchain audit layer](#blockchain-audit-layer-tamper-evidence)
and a [generative-AI operations assistant](#generative-ai-operations-assistant).
Neither is on the critical path — remove either and every transport behaves
identically.

## Stack

| Layer      | Tech                                                           |
| ---------- | -------------------------------------------------------------- |
| Frontend   | Vite 8, React 19, TypeScript, Tailwind CSS v4, oxlint           |
| Backend    | Node 20+, Express 5, Sequelize 6, zod 4, TypeScript (ESM)       |
| Database   | Postgres 17 (Docker), migrations via sequelize-cli              |
| Auth       | argon2id (`@node-rs/argon2`), JWT in an httpOnly cookie         |
| Maps       | Leaflet + react-leaflet, OpenStreetMap raster tiles             |
| Blockchain | Solidity 0.8, ethers 6, solc — Ethereum Sepolia                 |
| AI         | Google Gemini via `@google/genai` — function calling, read-only |
| Testing    | Vitest + Supertest, against a real Postgres                     |
| Tooling    | npm workspaces, tsx, concurrently                               |

## Getting started

```bash
cp .env.example .env     # edit if ports clash
npm install              # installs all three workspaces
npm run db:up            # start Postgres (host port 5433)
npm run migrate          # apply migrations
npm run seed             # two demo companies, so isolation bugs are visible
npm run dev              # Postgres + API :4000 + web :5173 + driver :5174
```

- Office app → <http://localhost:5173>
- Driver app → <http://localhost:5174> (**mobile only** — view it at ~390px wide)

Seeded office accounts use password `Password123!`:
`admin@northwind.test`, `dispatcher@northwind.test`, `viewer@northwind.test`,
`admin@meridian.test`, `dispatcher@meridian.test`. Signing in as two different
companies is the quickest way to eyeball tenant isolation.

Drivers sign in with an **email and a 6-digit PIN** instead:
`jasmin.delic@northwind.test` / `246810`.

`npm run gps:simulate -w backend` walks every moving transport along its own
ordered stops, writing a position event every 5 seconds, so the tracking screen
and the live map can be exercised without a telematics contract. It is a
development script, not a feature: no endpoint accepts positions from outside.

## Layout

```
.
├── docs/
│   ├── PRD.md           # authoritative product requirements
│   └── design-system.md # UI tokens, primitives, accessibility floor
├── CLAUDE.md            # working scope, domain model, lifecycle, conventions
├── .claude/             # skills, commands, agents, permissions
├── docker-compose.yml   # local Postgres
├── .env                 # one env file for Docker, API, and sequelize-cli
├── frontend/            # the office app  (:5173)
│   └── src/             # pages/, components/, hooks/, lib/, providers/
├── driver/              # the driver app  (:5174, mobile only)
│   └── src/             # pages/, components/, hooks/
└── backend/             # the API         (:4000)
    ├── contracts/       # TransportRegistry.sol
    ├── migrations/      # CommonJS .js, run by sequelize-cli
    ├── seeders/
    ├── tests/           # lib/, services/, controllers/
    └── src/             # routes/, controllers/, services/, models/, lib/
```

## Architecture

**The event timeline is the core.** Every meaningful action appends a
`TransportEvent` carrying `source` (`manual`, or `gps` from the simulator), the
actor, and a timestamp. Current status is a projection on `Transport` for fast
queries; the event stream is the truth and is **append-only** — corrections are
new events, never rewrites.

**Backend layering** — one direction only:

```
routes/        HTTP shape: path, method, middleware, zod validation. No logic.
controllers/   Translate HTTP <-> domain. Read req.auth, call one service, respond.
services/      All business logic. Tenant-scoped. Knows nothing about req/res.
models/        Sequelize models and associations.
```

Errors are **thrown in services** as `AppError(status, message)` and handled in
**one** error middleware. Controllers never `try/catch` to forward — Express 5
does that itself.

**Multi-tenancy is enforced here, never in the UI.** Every service function
takes `companyId` as its first parameter, and it comes from the authenticated
session — never from a request body, query or path. `findByPk` is banned for
tenant-scoped models. Another tenant's record returns **404**, never 403, because
a 403 would confirm it exists.

## Blockchain audit layer (tamper-evidence)

Important `TransportEvent` digests are published to a Solidity registry on
**Ethereum Sepolia**, so a company can later show that a record has not been
altered since it was anchored.

```
TransportEvent ──> canonicalEvent() ──> keccak256 ──> anchorEvent(eventRef,
   (Postgres)        frozen format        digest          transportRef, eventHash)
                                                         (Sepolia, hashes only)
```

**What reaches the chain is hashes and nothing else** — never cargo,
coordinates, driver, company or transport detail. Both on-chain identifiers
(`transportRef`, `eventRef`) are **salted with the owning company id** before
hashing, so two tenants' records are unlinkable on a public ledger where no
`WHERE` clause is protecting them.

**State the limit whenever this is presented:** the chain proves anchored data
has not been altered since it was anchored. It does **not** prove the real-world
event happened.

Design decisions worth knowing:

- **Nothing in the lifecycle calls it.** A background sweep looks for anchorable
  events that have no anchor row and queues them. That is what makes "a failed
  transaction must never block a transport operation" structural rather than a
  `try/catch` somebody can forget — there is no call site to fail at.
- **`lib/canonicalEvent.ts` is frozen.** Every anchor on chain is a digest of its
  output, so changing it would make past anchors unverifiable. A format change is
  a new payload version, never an edit. A golden-digest test is the tripwire.
- **Object keys are sorted** before hashing, because `metadata` is JSONB and
  Postgres does not return the key order it was given. Arrays keep their order —
  there, order *is* data.
- **Milestones only**: departures, arrivals, a stop served, cargo completed,
  delays and exceptions raised or cleared, and reaching a terminal status.
  Anchoring is for the facts a dispute turns on.
- **No endpoint creates, retries or deletes an anchor.** The sweep owns what gets
  published, so no request can bend the trail. Reads are open to viewers —
  checking that a record is unaltered is exactly what a read-only auditing role
  is for.
- **The contract is immutable**: one authorised submitter, no upgradeability, no
  pausing. A registry that can be rewritten afterwards undermines the only thing
  it is for. If the wallet is lost, past anchors stay verifiable (each row records
  its own contract address) and recovery is to deploy a fresh registry.
- **`assertExpectedChain`** refuses to submit unless the RPC answers for the
  configured chain id — the guard that stops a copy-pasted mainnet endpoint from
  spending real ETH.

```bash
npm run blockchain:preflight -w backend   # is the config usable? prints no secrets
npm run blockchain:deploy -w backend      # compile + deploy, once per network
```

Configured by `BLOCKCHAIN_ENABLED` (default `false`), `BLOCKCHAIN_RPC_URL`,
`BLOCKCHAIN_CHAIN_ID` (11155111 = Sepolia), `BLOCKCHAIN_PRIVATE_KEY` and
`BLOCKCHAIN_CONTRACT_ADDRESS`. Enabling the feature is what makes those
required, so the API boots with none of them set.

## Generative AI operations assistant

A natural-language question box on the dashboard — *"which licences expire
soon?"*, *"where is TR-2026-0004?"*, *"is anything delayed?"* — answered by
**Google Gemini** through **function calling**.

```
question ──> Gemini (+ tool DECLARATIONS)
         <── "call list_drivers({ licence: 'expiring_soon' })"   ← JSON, not a request
    run it locally:  driverService.listDrivers(companyId, …)     ← WHERE company_id = …
         ──> function result (projected through an output allowlist)
         <── "Two licences expire within 30 days: …"
```

**The model is not trained, tuned, or given documents.** It is handed a list of
read-only functions and calls them. Fine-tuning was rejected outright: weights
are shared across every tenant, so a model holding one company's data is a
cross-tenant leak with no `WHERE` clause to add — and it would be stale the
moment a truck moved. Retrieval embeddings are wrong here too; this is live
relational data, not a document corpus.

**Gemini never reaches the database and never reaches an endpoint.** A function
call is a *request for work*, which the backend decides whether to run.

Four things make it safe, and **none of them is a prompt instruction**:

1. **No tool declares a `companyId`.** The model has no parameter in which to
   name a tenant. The handlers close over the session's value per request and
   pass it to services that already require it, so a hallucinated id from
   another company simply returns nothing.
2. **Nothing writes.** Write services are not declared, and a model cannot call
   what it was never told exists. This matters because the timeline is
   append-only — a hallucinated status change could not be deleted.
3. **An output allowlist.** Results are projected field by field, not spread
   from a view. `list_drivers` returns a name, a status and a licence date;
   phone, email, licence number, notes and every cargo field stay behind.
4. **Office roles only.** A driver's 6-digit PIN is not a credential for
   free-text querying of the company's operations.

The six tools wrap services the office UI already uses, so a question about what
is delayed and the dashboard's delayed count come from one implementation:
`list_drivers` · `list_vehicles` · `list_transports` · `get_fleet_positions` ·
`get_dashboard_summary` · `run_report`.

### The free tier is a privacy constraint, not just a quota

On Google's free tier, content is **used to improve their products and may be
read by human reviewers**. Every prompt here carries a customer's operational
data, so the free tier is for **development against the seeded demo companies
only**. Real tenants need a linked billing account, where the paid-tier terms
apply. Check the
[current terms](https://ai.google.dev/gemini-api/docs/pricing) before enabling
it for anyone.

Quota drives the model choice: free-tier Flash allows **20 requests a day** while
Flash-Lite allows 500, and one question costs at least two requests. Hence
`gemini-3.5-flash-lite` and roughly 200 questions a day **shared across all
tenants**, because the quota is per Google project. An in-process throttle
refuses before spending a request rather than failing mid-answer.

The UI states the caveat where someone might act on it: answers are generated
from the company's own records and **can be wrong or incomplete** — check
anything consequential against the transport itself.

```bash
npm run assistant:preflight -w backend   # key + reachable models; prints no secrets
```

Configured by `ASSISTANT_ENABLED` (default `false`), `GEMINI_API_KEY`,
`GEMINI_MODEL`, `ASSISTANT_RPM_LIMIT` and `ASSISTANT_RPD_LIMIT`. No tests reach
Google: the suite installs a client that throws on any unstubbed call.

## Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | everything, in one terminal |
| `npm run build` | build all three workspaces |
| `npm run typecheck` | tsc across all workspaces |
| `npm run lint` | oxlint |
| `npm test -w backend` | the backend suite (Vitest, against `aether_test`) |
| `npm run db:up` / `db:down` | start / stop Postgres |
| `npm run db:reset` | **destroys** the volume, then starts clean |
| `npm run db:psql` | psql shell inside the container |
| `npm run migrate` | apply pending migrations |
| `npm run migration:new -- <name>` | create a migration (from `backend/`) |
| `npm run seed` | the two demo companies |
| `npm run gps:simulate -w backend` | dev-only position feed |
| `npm run blockchain:preflight -w backend` | chain config check |
| `npm run assistant:preflight -w backend` | Gemini config check |

Install dependencies from the repo root, targeting a workspace:

```bash
npm install express-rate-limit -w backend
npm install react-router -w frontend
```

## Testing

```bash
npm run test:prepare -w backend   # create + migrate aether_test
npm test -w backend
```

The suite runs against a **separate database** and refuses to start unless the
name ends in `_test`. Every test creates its own tenant, so two tests cannot see
each other's rows — the same reason the application is safe. Every rule is
tested in **both** directions: that it allows the valid case, and that it
refuses the invalid one with the right status code. `tenantIsolation.test.ts`
sweeps every tenant-scoped endpoint in one place rather than trusting each
resource's suite to have remembered.

## Notes

- **Multi-tenancy is enforced in the backend.** Scoped by `companyId` at the
  service and database layer, never in the UI alone. See `backend/CLAUDE.md` —
  this is the project's one inviolable rule.
- **Auth tokens are httpOnly cookies**, so `api()` sends `credentials: 'include'`
  and the frontend never reads a token. Cookies are scoped by host and **cannot
  carry a port**, so in local development the office and driver apps share one
  session cookie on `localhost`. Use two browser profiles, or `127.0.0.1` for one
  of them. In production they get distinct hostnames and the problem disappears.
- **One `.env` at the root** feeds docker-compose, the API, and sequelize-cli, so
  credentials can't drift. `.env` is git-ignored; document new keys in
  `.env.example`.
- **Postgres is on host port 5433**, not 5432 — a native Postgres already owns
  5432 on this machine. Inside the container it is still 5432.
- **Backend is ESM**: relative imports need the `.js` extension (`./env.js`), even
  from `.ts` source. `migrations/` and `seeders/` are pinned back to CommonJS by a
  one-line `package.json` in each, which is what sequelize-cli expects.
- **Tailwind v4 has no config file.** Design tokens live in the `@theme` block in
  `frontend/src/index.css`.
- **Dev proxy**: both frontends forward `/api/*` and `/health` to `:4000`, so app
  code uses relative URLs and never hits CORS.
- **Quantities, weights and coordinates are `DECIMAL`** and travel as **strings**
  all the way to the UI. Never `Number()` them in passing — that is exactly what
  the column type exists to prevent.
