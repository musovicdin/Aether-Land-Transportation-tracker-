# Aether

Multi-tenant SaaS **Transportation Management System (TMS)**. The platform
provider operates the software; each customer company manages its own vehicles,
drivers, transports, routes, stops, loading/unloading operations, and
transport tracking.

**[`docs/PRD.md`](docs/PRD.md) is the authoritative product scope.**

Three modules: **Dashboard** (KPIs, active transports, delays) ·
**Transportation & Shipments** (transports, fleet, locations, routes) ·
**Tracking & Reports** (status, event history, reports).

The MVP uses manual transport updates. GPS tracking, a mobile driver app, route
optimization, and advanced analytics are later phases — the architecture stays
ready for them without being built for them yet.

## Stack

| Layer    | Tech                                                      |
| -------- | --------------------------------------------------------- |
| Frontend | Vite 8, React 19, TypeScript, Tailwind CSS v4, oxlint      |
| Backend  | Node 20+, Express 5, Sequelize 6, zod, TypeScript (ESM)    |
| Database | Postgres 17 (Docker), migrations via sequelize-cli         |
| Tooling  | npm workspaces, tsx, concurrently                          |

## Getting started

```bash
cp .env.example .env     # already done once; edit if ports clash
npm install              # installs both workspaces
npm run db:up            # start Postgres (host port 5433)
npm run dev              # Postgres + API :4000 + web :5173
```

Open http://localhost:5173 — the page reports whether it can reach the API.

## Layout

```
.
├── docs/PRD.md          # authoritative product requirements
├── CLAUDE.md            # working scope, domain model, lifecycle, conventions
├── .claude/             # skills, commands, agents, permissions (see .claude/README.md)
├── docker-compose.yml   # local Postgres
├── .env                 # one env file for Docker, API, and sequelize-cli
├── frontend/
│   ├── CLAUDE.md
│   ├── .claude/skills/  # add-component
│   └── src/             # api.ts, App.tsx, index.css, main.tsx
└── backend/
    ├── CLAUDE.md
    ├── .claude/skills/  # add-endpoint, db-migration, transport-event,
    │                     #   tenant-isolation-audit
    ├── migrations/      # CommonJS .js, run by sequelize-cli
    ├── seeders/
    └── src/             # index.ts, app.ts, env.ts, db/
```

## Architecture

**The event timeline is the core.** Every meaningful action appends a
`TransportEvent` carrying `source` (`manual` now, `gps` in Phase 2), the actor,
and a timestamp. Current status is a projection on `Transport` for fast queries;
the event stream is the truth and is **append-only** — corrections are new events,
never rewrites. This is what makes GPS a later insert rather than a redesign.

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

## Scripts

| Command                 | Does                                        |
| ----------------------- | ------------------------------------------- |
| `npm run dev`           | everything, in one terminal                 |
| `npm run build`         | build both workspaces                       |
| `npm run typecheck`     | tsc across both workspaces                  |
| `npm run lint`          | oxlint (frontend)                           |
| `npm run db:up` / `db:down` | start / stop Postgres                   |
| `npm run db:reset`      | **destroys** the volume, then starts clean  |
| `npm run db:psql`       | psql shell inside the container             |
| `npm run migrate`       | apply pending migrations                    |
| `npm run migration:new -- <name>` | create a migration (from `backend/`) |

Install dependencies from the repo root, targeting a workspace:

```bash
npm install express-rate-limit -w backend
npm install react-router -w frontend
```

## Notes

- **Multi-tenancy is enforced in the backend.** Every company's data is scoped by
  `companyId` at the service and database layer, never in the UI alone. See
  `backend/CLAUDE.md` — this is the project's one inviolable rule.
- **Auth tokens are httpOnly cookies**, so `api()` sends `credentials: 'include'`
  and the frontend never reads a token.
- **One `.env` at the root** feeds docker-compose, the API, and sequelize-cli, so
  credentials can't drift. `.env` is git-ignored; document new keys in `.env.example`.
- **Postgres is on host port 5433**, not 5432 — a native Postgres already owns
  5432 on this machine. Inside the container it is still 5432.
- **Backend is ESM**: relative imports need the `.js` extension (`./env.js`), even
  from `.ts` source. `migrations/` and `seeders/` are pinned back to CommonJS by a
  one-line `package.json` in each, which is what sequelize-cli expects.
- **Tailwind v4 has no config file.** Design tokens live in the `@theme` block in
  `frontend/src/index.css`.
- **Dev proxy**: the frontend forwards `/api/*` and `/health` to `:4000`, so app
  code uses relative URLs and never hits CORS.
