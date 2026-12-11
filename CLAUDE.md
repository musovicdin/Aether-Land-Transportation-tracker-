# Aether

Multi-tenant SaaS **Transportation Management System (TMS)**. The platform
provider operates the software; each customer company manages its own
transportation operations and resources.

**`docs/PRD.md` is the authoritative product scope.** This file is the working
subset that shapes day-to-day decisions. When they disagree, the PRD wins — and
tell me, so this file gets fixed.

## What it is

Aether manages the **movement of cargo**, not the cargo itself: factory →
warehouse, factory → market/customer, warehouse → warehouse, warehouse →
market/customer, and journeys with multiple ordered stops.

Three functional modules, plus Settings alongside them:

1. **Dashboard** — active / upcoming / completed / delayed counts, fleet and
   driver availability, active transports table, recent activity, status
   distribution.
2. **Transportation & Shipments** — transports, stops, vehicles, drivers,
   locations, loading/unloading. The core operational module.
3. **Tracking & Reports** — current status, stop progress, full event history,
   and seven MVP reports.
4. **Settings** — company profile, users & permissions, general settings.

**Tracking in the MVP is manual.** Authorized users record each step — and since
slice 14 the driver is one of those authorized users, recording their own steps
from a phone. GPS/telematics, route optimization, and advanced analytics remain
Phase 2–3. Keep the event model ready for them; **do not build them now**.

The **driver app was explicitly reprioritized** out of PRD §5.2's Phase 2 on
2026-12-08, at the product owner's request, to exercise the whole operational
loop end to end. It is a deliberate reorder, not a drift — noted here because
the PRD still files it under Phase 2.

The one exception is a **development simulator**: `npm run gps:simulate -w backend`
walks each moving transport along its own ordered stops and writes
`position_reported` events with `source: 'gps'` every 5 seconds, so the tracking
screen and the live map can be exercised without a telematics contract. It is a
script, not a feature — no endpoint accepts positions from outside, and nothing
in the app depends on it running. It exists to prove the seam fits.

## Core development rule

**Prioritize simplicity, maintainability, and scalability. Never overengineer or
add functionality outside the defined product scope.**

- **Strict multi-tenant isolation**, enforced in the backend and database
  authorization layer — never the frontend alone. See `backend/CLAUDE.md`; this is
  the rule with no exceptions.
- **Prioritize the complete transport workflow over decorative dashboards.** Build
  and validate the domain model, tenant isolation, lifecycle rules, and event
  architecture before investing in dashboard styling.
- **Build the MVP first.** Post-MVP features stay out unless explicitly reprioritized.
- No speculative abstractions. A second concrete use case justifies an abstraction;
  an imagined one does not.

### Out of scope — do not build

Production planning or monitoring · product catalogs or SKUs · inventory and stock
management · warehouse inventory operations · product-level traceability · recipes
or manufacturing · barcode-based product tracking · full ERP functionality.

Cargo data stays **minimal and optional**: description/type, weight or quantity,
handling instructions, and delivery discrepancies. Nothing more. If a request
needs one of the above, say so and ask before building it.

## Domain model

Use these exact entity names in code, tables, and conversation.

| Entity | Meaning |
| --- | --- |
| **Company** | The tenant. Root of every ownership chain. |
| **User** | A person. Belongs to companies through `CompanyMembership`, not directly. |
| **CompanyMembership** | Joins a user to a company **with a role**. Authorization reads this. |
| **Transport** | One complete journey. Belongs to one company. The central entity. |
| **TransportStop** | An ordered point on the route. Type: Pickup, Delivery, or Both. References a `Location` in the same company. |
| **Vehicle** | Truck/van. Status: Available, Assigned, Maintenance, Inactive. |
| **Driver** | Person assigned to a transport; has licence details and availability. |
| **Location** | Reusable company place: factory, warehouse, DC, market, delivery point. |
| **TransportEvent** | Append-only timeline entry. The audit trail and the GPS seam. |
| **LoadingRecord** / **UnloadingRecord** | What happened at a stop: timestamps, responsible user, optional quantity, confirmation, discrepancy notes. |
| **Attachment** | Optional, if included in MVP. |

Relationships: a Company has many memberships, transports, vehicles, drivers,
and locations. A Transport belongs to one Company, has one or more
ordered TransportStops, and many TransportEvents. A TransportStop references a
Location **in the same company**.

### Transport lifecycle

Statuses: `draft` · `planned` · `ready_for_dispatch` · `loading` · `dispatched` ·
`in_transit` · `arrived` · `unloading` · `completed` · `cancelled`.

**Delay and exception are flags, not statuses.** A transport can be `in_transit`
*and* delayed at once. Model them as condition fields maintained from
`delay_reported` / `delay_cleared` / `exception_reported` / `exception_resolved`
events — never as a lifecycle status.

Allowed transitions are **validated in the backend** — the table lives in
`backend/src/services/transportLifecycle.ts` and is the single definition. The
API returns the valid moves for a transport as `allowedTransitions`, so the UI
renders actions from the backend's table instead of keeping a second copy.
Never rely on frontend-only status rules.

### The event timeline is the architecture

Every meaningful action appends a `TransportEvent` carrying `eventType`, `source`
(`manual` now, `gps` later), `timestamp`, `userId` for manual actions, optional
`locationId`/coordinates, and `metadata`.

- **Append-only.** Never overwrite or delete an event to change current status.
  Corrections are new, visible events — never silent rewrites.
- Current status is stored on `Transport` as a **projection** for fast queries;
  the event history remains the truth.
- Manual and future GPS events share **one format**, so GPS events later land in
  the same timeline with no redesign.

## Roles

Four exist: **Company Admin** (full company access and settings),
**Dispatcher** (create/update transports, assign vehicles and drivers), **Viewer**
(read-only tracking and reports), and **Driver** (their own assignments only —
added with the driver app, slice 14). **Transport Manager** still waits for a
use case; an unused role value is an unguarded one, so it is not added
speculatively.

**`driver` is not an office role.** Every office router applies
`requireOfficeRole` (admin / dispatcher / viewer) and the driver reaches only
`/api/driver/*`. That allowlist runs in both directions and is the boundary —
see `backend/CLAUDE.md`.

**Platform Administrator is separate** from all company-user access — it manages
customer companies and platform settings, and must never expose one tenant's
operational data to another. Do not fold it into the company role enum.

Permissions are enforced in the backend. Navigation and actions are
permission-aware in the UI as a convenience, never as the boundary.

## Non-negotiable business rules

From the PRD §9. These are requirements, not preferences:

1. Every tenant-owned record is company-scoped.
2. Backend authorization verifies **company membership and role** on every
   protected operation.
3. Linked resources (vehicle, driver, location, stop, event) must belong to the
   **same company** as the transport.
4. **Prevent overlapping active assignments** for vehicles and drivers, accounting
   for schedules and operational status.
5. A transport supports an **ordered** list of stops.
6. Event history is preserved.
7. Current status is efficiently queryable.
8. Manual and GPS events share a common format.
9. Timestamps stored in **UTC**; displayed in the company/user timezone.
10. Lifecycle transitions validated in the backend.
11. The **actor** is recorded for every manual operational action.
12. Cancellations, exceptions, and corrections never silently destroy history.
13. Dashboard counts and reports are tenant-scoped.
14. Exports and attachments are tenant-authorized too.

## Layout

| Path | What lives there |
| --- | --- |
| `docs/PRD.md` | Authoritative product requirements |
| `docs/design-system.md` | UI tokens, primitives, accessibility floor |
| `frontend/` | Vite + React 19 + TypeScript + Tailwind v4 — the office app (see its `CLAUDE.md`) |
| `driver/` | The driver app. Same stack, **mobile only** (see its `CLAUDE.md`) |
| `backend/` | Express 5 + Sequelize 6 + Postgres (see its `CLAUDE.md`) |
| `backend/contracts/` | `TransportRegistry.sol` — the blockchain audit layer |
| `docker-compose.yml` | Local Postgres only |
| `.env` | Single env file for Docker, the API, and sequelize-cli |

**Three** npm workspaces: `backend`, `frontend`, `driver`. Always install from the
repo root with `-w`: `npm install <pkg> -w backend` — never
`cd backend && npm install`.

## Commands

```bash
npm install            # install every workspace
npm run db:up          # start Postgres (detached, host port 5433)
npm run dev            # Postgres + API (:4000) + web (:5173) + driver (:5174)
npm run build          # build both workspaces
npm run typecheck      # tsc across both workspaces
npm run lint           # oxlint on the frontend
npm run migrate        # apply Sequelize migrations
npm test -w backend    # the backend suite (Vitest, against aether_test)
npm run db:reset       # destroy the volume and start clean
npm run db:psql        # psql shell into the container
npm run assistant:preflight -w backend   # is the Gemini config usable? prints no secrets
```

## Shared conventions

- **API contract.** Success is `{ data }`, failure is `{ error }` — never a bare
  array. Lists are `{ data: [...], meta: { total, page, pageSize } }`.
- **Naming across the wire.** JSON and TypeScript are `camelCase`; Postgres columns
  are `snake_case`. Sequelize bridges this with `underscored: true` — `companyId`
  in code is `company_id` in SQL. Write migrations in snake_case.
- **Status and type values are `snake_case` strings** (`ready_for_dispatch`,
  `in_transit`) with a TypeScript union, not Postgres enums.
- **Timestamps** are `TIMESTAMPTZ`, stored UTC, crossing the wire as ISO-8601.
  Format for display only, in the company/user timezone. Never store a formatted date.
- **Planned vs. actual are separate fields.** `plannedDepartureAt` and
  `actualDepartureAt` are never the same column.
- **IDs** are `UUID` primary keys. A `Transport` also has a human-readable
  `reference` that is **unique per company**, not globally.
- **Quantities and weights** never use floats — `DECIMAL`, handled as strings.
- **Readable destructuring.** Several fields get one line each; don't nest more
  than one level deep.

## Implementation order

Per PRD §13, build in this order:

1. Authentication and multi-company architecture — **done**
2. Company membership, roles, permissions — **done**
3. Locations — **done**
4. Vehicles — **done**. **Trailers are out of scope** — PRD §4.4 makes them
   conditional and the decision is: not required. Do not build trailer CRUD or a
   trailer association on transports unless this line changes.
5. Drivers — **done**
6. Transport creation and management — **done**. Includes the lifecycle machine,
   the append-only event timeline, and assignment-conflict prevention, because a
   transport whose status cannot move and leaves no history is not a transport.
7. Multiple stops and route workflow — **done**. Ordered stops, reordering, the
   stop machine (`pending → arrived → in_progress → completed`), served-in-order
   enforcement, and the two lifecycle rules that were waiting on it: `planned`
   needs a stop, `completed` needs them all served.
8. Loading/unloading operations — **done**. `LoadingRecord` and `UnloadingRecord`
   at a stop, started and completed separately, with optional quantity/weight,
   confirmation and delivery discrepancies. Stop type decides which operation
   belongs where; a stop cannot be marked served with work still open.
9. Statuses and event timeline — **done**. The timeline was already the
   lifecycle's backbone from step 6; this step settled what it does *not* carry.
   There is no `notes` column on `TransportEvent`: free text goes in `metadata`,
   because a dedicated column would have changed the anchored event payload for
   one text field.
10. Transport tracking/search — **done**. `position_reported` events with
    `source: 'gps'`, the latest position projected onto every transport, and a
    tracking screen that polls. Positions are hidden from the timeline by
    default and counted as `hiddenPositions`, so a 5-second feed cannot bury the
    operational history it shares a table with.
11. Dashboard — **done**. One request (`GET /api/dashboard`) for every number, so
    the headline metrics and the tables under them describe the same moment.
    "Completed today" is computed in the **company's** time zone.
12. Basic reports — **done**. All seven, behind one `GET /api/reports/:report`.
    Excel/PDF export stays Phase 2.

**The MVP build order is complete.** Anything further is a new slice: name it,
say which of the twelve it builds on, and add it here before starting.

13. **Live fleet map** — **done** (2026-12-07). The first named slice past the
    §13 order; it builds on step 10 (tracking supplies the positions) and step
    11 (the dashboard is where it lives). `GET /api/tracking/fleet` returns the
    transports currently on the road with their last fix and their ordered
    stops, and a Leaflet map on the dashboard draws them over OpenStreetMap
    tiles. Two things it deliberately does not do: there is **no routing
    service**, so a leg is a straight line between stops and the UI says so;
    and it adds **no new write path** — positions still arrive only through
    `recordPosition`, from a manual report or the simulator.

    It needed one schema change: `locations.latitude/longitude`, nullable
    DECIMAL(9,6). PRD §4.6 does not ask for coordinates, but a map has to put
    a warehouse somewhere, and a nine-city table hidden inside a development
    script could never answer that for a company's own places. There is no
    geocoder: a coordinate is typed in or left blank, and a location without
    one is simply absent from the map.

14. **Driver app** — **done** (2026-12-08). A separate `driver/` workspace on
    **:5174**, mobile only, where a driver confirms their own statuses. Builds
    on step 2 (memberships and roles), step 5 (drivers), step 6 (the lifecycle
    and the event timeline), and step 7 (ordered stops).

    It contains **no business rules**. Every action delegates to
    `transportService` / `stopService`, so a driver confirming an arrival and a
    dispatcher recording the same arrival are the same operation writing the
    same event. What the slice actually adds is an **authorization surface**:

    - **A `Driver` row is a resource; a `User` is an account.** They were
      unrelated until now. `drivers.user_id` is nullable and stays that way —
      a driver with no login is still a perfectly good driver, exactly like a
      location with no coordinates.
    - **A second scoping axis.** Everywhere else `companyId` is the whole
      boundary. Here a driver must also not see a COLLEAGUE's run, so every
      query is scoped by `companyId` AND `driverId`, resolved from the session
      and never accepted from the client. Both failures are 404.
    - **Email + a 6-digit PIN**, argon2id-hashed, with a 5-attempt lockout —
      and `loginWithPin` resolves ONLY a `driver` membership, so a PIN can
      never open an admin account.
    - **Accounts come from a seeder, and nothing else.** There is no
      invitation, no self-registration and no endpoint that mints a driver
      credential. An invitation flow was built and then removed on
      2026-12-08 as unnecessary for now; if it comes back, the decisions worth
      repeating are in that commit's reasoning — chiefly that granting a
      driver membership to an email which already has an account writes a weak
      credential onto an account whose owner never proved they control it.
    - **`requireOfficeRole`** on every office router. Adding the role was not
      the no-op it looked like: writes were already guarded, but reads were
      not, so a driver would have been able to list every transport, location
      and colleague in the company.

    Deliberately **not** in it: cargo quantities and discrepancies (statuses
    only), GPS from the phone (the simulator still owns positions, and
    `source: 'gps'` still means a device), offline support, and push
    notifications.

15. **Operations assistant** — **done** (2026-12-10). A natural-language
    question box over the company's own operational data, answered by Google's
    Gemini (`gemini-3.5-flash-lite`) through **function calling**. Builds on
    step 10 (tracking supplies positions), step 11 (dashboard aggregates),
    step 12 (the seven reports) and slice 14's authorization surface.

    **An addition to the PRD**, like blockchain anchoring, and off by default
    (`ASSISTANT_ENABLED=false`). No module calls it; removing it would change
    no transport behaviour.

    The decision that shapes everything else: **the model is not trained, tuned
    or given documents.** It is given a list of READ-ONLY functions and calls
    them. Fine-tuning was rejected outright — weights are shared across every
    tenant, so one model holding one company's data is a cross-tenant leak with
    no `WHERE` clause to add. It would also be stale the moment a truck moved,
    and "where is this driver" is a question about right now.

    Four things make it safe, and **none of them is a prompt instruction**:

    - **No tool takes a `companyId`.** The declarations have no such parameter,
      so the model has nothing to name a tenant with. `buildTools(companyId)`
      closes over the session's value per request and passes it as the first
      argument to services that already require it.
    - **Nothing writes.** Write services are simply not declared — the model
      cannot call what it was never told exists. This matters because the event
      timeline is append-only: a hallucinated status change could not be
      deleted afterwards. Writes would be a separate slice with a
      confirm-before-execute step.
    - **An output allowlist.** Tool results are projected field by field, not
      spread from a view. `list_drivers` returns a name, a status and a licence
      date; the phone, email, licence number and notes on `DriverView` never
      leave the building, and no cargo field does either.
    - **`requireOfficeRole`.** A driver's six-digit PIN is not a credential for
      free-text querying of the company's operations. `/api/driver/*` remains
      the complete list of what a driver can do.

    **The free tier is the real constraint, and it is a privacy one.** On
    Google's free tier, content is used to improve their products and may be
    read by human reviewers. Prompts here contain customers' operational data,
    so the free tier is for development against the seeded demo companies
    only — real tenants need a linked billing account, where the paid-tier
    terms apply. Verify the current terms before enabling it for anyone.

    Quota shapes the design too: free-tier Flash allows 20 requests a **day**,
    Flash-Lite 500, and a question costs at least two requests. So ~200
    questions a day, shared across every tenant, because the quota is per
    Google project. `AssistantThrottle` refuses before spending a request.

    Deliberately **not** in it: conversation history (one question, one
    answer — threads need a tenant-scoped table and a migration), streaming,
    and any question about inventory, SKUs or production, which the PRD puts
    out of scope and the database does not hold.

If asked to jump ahead, build it — but say which earlier step it depends on.

### Blockchain anchoring — alongside, not inside

An **addition to the PRD**, agreed 2026-12-06 and started once step 8 froze the
event payload. Important `TransportEvent` digests are published to Ethereum
Sepolia so a company can prove a record has not been altered since.

It is deliberately **not a step in this list**: no lifecycle code calls it, it
is off by default, and removing it would change no transport behaviour. Hashes
only — never cargo, coordinates, driver, company or transport detail. See
`backend/CLAUDE.md` for the rules, especially that `lib/canonicalEvent.ts` is
frozen and a format change means a new version, never an edit.

Always state the limit when presenting it: the chain proves anchored data has
not been altered since; it does not prove the event happened.

## Ground rules

- **Verify, don't assume.** After a change, run the relevant `typecheck` / `build`
  / `test` and report the real output. Never claim something works without
  running it.
- **Backend changes come with tests.** `backend/tests/` covers each service and
  controller, and every rule is tested in both directions — that it allows the
  valid case and that it refuses the invalid one with the right status code.
  See `backend/tests/README.md`.
- **No secrets in git.** `.env` is ignored; document new keys in `.env.example`.
- **Schema changes go through migrations.** Never `sequelize.sync()` against a
  database with data in it.
- **Ask before destructive work** — dropping tables, `db:reset`, rewriting history.

## Skills

Reusable procedures live in `.claude/skills/` (root), `frontend/.claude/skills/`,
and `backend/.claude/skills/`. See `.claude/README.md` for the full map.
