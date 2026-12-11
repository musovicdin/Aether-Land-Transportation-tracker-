# Backend

Express 5 · Sequelize 6 · Postgres · TypeScript (ESM). API on **:4000**.

Read the root `CLAUDE.md` first — product scope, domain model, lifecycle, roles,
and the shared API contract live there. `docs/PRD.md` is authoritative.

## Multi-tenancy — the rule with no exceptions

Every company's data is isolated by `companyId`, enforced **here**, not in the UI.

1. **`companyId` comes from the authenticated session only.** Read it with
   `authOf(req)` from `src/lib/authContext.ts` — never `req.auth` directly, so a
   route that forgot `requireAuth` returns a clean 401 instead of throwing on
   `undefined`. `requireAuth` populates it by resolving the user's
   **`CompanyMembership`** on every request: the membership grants access and
   carries the role, so revoking it takes effect immediately rather than at token
   expiry. **Never** read `companyId` from `req.body`, `req.query`, or
   `req.params`; a client that can name its own tenant is not multi-tenant.
2. **Every service function takes `companyId` as its first parameter.** A missing
   tenant scope then becomes a type error rather than a silent data leak.
   ```ts
   export async function getTransport(companyId: string, transportId: string) { … }
   ```
3. **Scope in the `WHERE`, never after the fetch.** `findOne({ where: { id, companyId } })`
   — not `findByPk(id)` followed by an `if`. The second form leaks existence and is
   one forgotten check from a breach.
4. **Every tenant-scoped table** has `company_id UUID NOT NULL` with an FK to
   `companies` and an index. Compound unique constraints include `company_id` — a
   licence plate and a transport `reference` are unique **per company**, not globally.
5. **Validate every referenced resource belongs to the same company** — vehicle,
   driver, location, stop, event. This is PRD §9.3 and the most likely
   place a leak appears.
6. **Nested resources verify the whole chain.** A stop belongs to a transport
   belongs to a company; loading a stop by id must still constrain on `companyId`
   through the join, with `required: true`.
7. **`findByPk` is banned** for tenant-scoped models. Use a scoped `findOne`.
8. **Reports, dashboard aggregates, exports, attachment downloads, and any
   background job are tenant-scoped too** (PRD §9.13–14). A `COUNT(*)` with no
   `company_id` is the same bug as an unscoped `SELECT`.

**The `driver` role is an allowlist in both directions.** Office routers apply
`requireOfficeRole` (`company_admin` / `dispatcher` / `viewer`) right after
`requireAuth`; a driver reaches only `/api/driver/*`. Adding the role was NOT
the no-op it first appeared: writes were already guarded by
`requireRole('company_admin', 'dispatcher')`, but reads were guarded by
`requireAuth` alone, so without that floor a driver could have listed every
transport, location, vehicle and colleague in the company. A new office router
needs that line.

**Platform Administrator is a separate axis**, not a company role. Platform-admin
routes never read tenant operational data. Keep that authorization path distinct
from `requireAuth` — do not add a `platform_admin` value to the membership role enum.

If you catch yourself writing a query against a tenant table with no `companyId`
in it, stop — that is a bug even if the test passes.

## Lifecycle — validated here, never in the frontend

Statuses: `draft` `planned` `ready_for_dispatch` `loading` `dispatched`
`in_transit` `arrived` `unloading` `completed` `cancelled`.

The table below is **implemented** in `src/services/transportLifecycle.ts` and
verified end to end. It is the only definition — `assertTransition` is the one
way a status changes, and `allowedTransitions(status)` is what the API hands the
UI so the frontend never keeps its own copy.

| From | May go to |
| --- | --- |
| `draft` | `planned`, `cancelled` |
| `planned` | `ready_for_dispatch`, `draft`, `cancelled` |
| `ready_for_dispatch` | `loading`, `cancelled` |
| `loading` | `dispatched`, `in_transit`, `cancelled` |
| `dispatched` | `in_transit`, `cancelled` |
| `in_transit` | `arrived`, `cancelled` |
| `arrived` | `loading`, `unloading`, `in_transit`, `cancelled` |
| `unloading` | `in_transit`, `completed`, `cancelled` |
| `completed` | — terminal |
| `cancelled` | — terminal |

Rules on top of the table:

- The machine lives in **one place** — `canTransition(from, to)` plus the
  transition map in `src/services/transportLifecycle.ts`. Never scatter status
  checks across controllers.
- **Rules that depend on the transport's contents, not just its current status,
  go in `assertStatusPreconditions`** in `transportService.ts` — that is where
  "ready for dispatch needs a vehicle and a driver" lives, and where the
  stop-dependent rules below belong when stops exist.
- **A transport cannot reach `completed` until every required stop is completed**
  and final delivery is satisfied, unless an authorized user cancels or closes it
  through the explicit exception workflow. **Not yet enforced** — it needs the
  `TransportStop` table, so it is added with it. Same for "`planned` requires at
  least one stop". Neither is stubbed: a half-written rule reads as if it were
  already enforced, which is worse than its absence.
- Multi-stop journeys cycle `in_transit → arrived → loading|unloading → in_transit`
  once per stop. Stop status is its own small machine:
  `pending → arrived → in_progress → completed`.
- **Delay and exception are flags, never statuses.** Maintain condition fields on
  the transport from `delay_reported`/`delay_cleared` and
  `exception_reported`/`exception_resolved` events. A transport is `in_transit`
  *and* delayed simultaneously.
- An invalid transition is `409`, with a message naming the current status.

## Events — append-only, and the GPS seam

Every meaningful action appends a `TransportEvent` **in the same transaction** as
the state change it describes:

```ts
await sequelize.transaction(async (tx) => {
  await transport.update({ status: next }, { transaction: tx });
  await TransportEvent.create(
    {
      companyId,
      transportId: transport.id,
      eventType: 'departed',
      source: 'manual',          // 'gps' arrives in Phase 2 — same table, same shape
      userId: actorId,           // required for every manual action (PRD §9.11)
      locationId: stop?.locationId ?? null,
      metadata: { fromStatus: prev, toStatus: next },
      occurredAt: new Date(),
    },
    { transaction: tx },
  );
});
```

- **Never `UPDATE` or `DELETE` an event** to change current state. Corrections are
  new events that make the correction visible (PRD §9.12).
- Status on `Transport` is a **projection** for fast queries; the event stream is
  the truth. The two are written together or not at all — hence the transaction.
- `source` and `userId` exist from day one. They are what makes GPS a later
  *insert* rather than a redesign.
- A state change with no event is a bug.

## Assignment conflicts

Before assigning a vehicle or driver, verify it has no **overlapping active
assignment** (PRD §9.4). Implemented in `transportService.assertResourceFree`.

The rule, which is stricter than it first looks:

> Two transports clash unless their planned windows can be **proven** disjoint.

An unknown bound is not disjoint. If either transport has no planned window, the
answer is "they clash" — a false clash costs a dispatcher one date entry, while a
missed clash promises one truck to two journeys. Terminal transports
(`completed`, `cancelled`) are excluded, so a finished journey never blocks a new
one. The 409 names the transport it conflicts with.

**What makes the check safe under concurrency** is that the vehicle or driver row
is loaded with `lock: transaction.LOCK.UPDATE` *before* the conflict query runs.
Two dispatchers assigning the same vehicle serialise on that row, so the second
one sees the first one's transport. Without the lock both would find an empty
holder list and both would succeed. A DB exclusion constraint is still the
eventual right answer; this is enough for the MVP.

Changing the schedule **re-runs the check** against resources already held
(`updateTransport`), because moving a window can create a clash that did not
exist when the vehicle was assigned.

Assignment also refuses what is statically impossible: a vehicle in
`maintenance`/`inactive`, a driver `on_leave`/`inactive`, and — the rule
`driverService` deliberately leaves out — a driver whose **licence has expired**.
That belongs here, where the transport is in hand.

### Releasing resources

`releaseVehicle`/`releaseDriver` return a resource to `available` **only once no
other non-terminal transport holds it** (`stillHeld`). A driver freed from one
journey may still be mid-route on another. `maintenance`/`on_leave`/`inactive`
are left untouched: those are operator decisions, not assignment state.

## Transport references

`TR-2026-0001`, unique **per company** and restarting each January. Generated in
`nextReference` from the highest existing value — no counter column, so there is
no second place for the sequence to be wrong.

A **per-company advisory lock** (`pg_advisory_xact_lock`, keyed by
`referenceLockKey(companyId)`) is what makes "read the max, insert max + 1" safe.
This was found the hard way: with only an optimistic retry, 6 simultaneous
creates produced two 500s because every retry re-collided. With the lock, 12
simultaneous creates yield 12 distinct references, and two companies allocate
independently. The unique index and the retry remain as a backstop.

## Layering

Request flows one direction. A layer may only call the one below it.

```
routes/        HTTP shape: path, method, middleware, zod validation. No logic.
controllers/   Translate HTTP <-> domain. Read req.auth, call one service, respond.
services/      All business logic and rules. Tenant-scoped. Knows nothing about req/res.
models/        Sequelize models and associations.
```

| Folder | Holds | Never |
| --- | --- | --- |
| `src/routes/` | one router per resource, mounted in `app.ts` | business logic, DB calls |
| `src/controllers/` | one function per endpoint | SQL, rule checks, forwarding `try/catch` |
| `src/services/` | the real work; throws `AppError` | `req`, `res`, status codes |
| `src/models/` | table definitions, associations | business rules |
| `src/middleware/` | `requireAuth`, `requireRole`, `validate`, `errorHandler` | |
| `src/schemas/` | zod request schemas + their inferred types | business logic |
| `src/lib/` | `errors.ts`, `pagination.ts`, `validated.ts`, small helpers | a junk drawer |

A controller that is a one-line pass-through is correct and expected. Do not
"optimize" it away by calling a service from a route.

## Error handling — throw in services, handle in one place

Deliberately the simplest arrangement that works. Do not add more.

- **Services throw** `AppError` with a status code:
  ```ts
  throw new AppError(404, 'Transport not found');
  throw new AppError(409, 'Vehicle is already assigned to an active transport');
  throw new AppError(409, 'Cannot complete a transport with pending stops');
  ```
- **Controllers do not catch.** Express 5 forwards a rejected promise to the error
  middleware automatically. No `asyncHandler`, no wrapper, no `try/catch` whose
  only job is `next(err)`.
- **One error middleware** in `src/app.ts` is the only place mapping an error to a
  response: an `AppError` becomes `{ error: message }` with its status; anything
  else is logged and becomes a generic 500. Never leak an internal message in
  production.
- **Input validation** is the `validate` middleware from the route's zod schema,
  returning `400` with `{ error }`. Services assume shape-valid input and check
  only **business** rules.

`AppError` (create at `src/lib/errors.ts` if absent):

```ts
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
```

Only `try/catch` when you genuinely handle the error — adding context, a fallback,
releasing a resource. Catching to re-throw the same thing is noise.

### Status codes

`400` validation · `401` not signed in · `403` signed in but role not permitted ·
`404` missing **or another tenant's** (never confirm existence) · `409`
business-rule conflict, invalid transition, assignment clash.

## Code style

- **Readable destructuring.** Several fields get one line each; don't nest deeper
  than one level, and don't destructure just to re-assemble the same object.
  ```ts
  // good
  const { vehicleId, driverId, plannedDepartureAt } = req.body;

  // avoid — nested and unreadable
  const { data: { transport: { stops: [{ location }] } } } = result;
  ```
- **Name things from the domain model** in the root `CLAUDE.md`: `transport`,
  `transportStop`, `loadingRecord` — not `item`, `data`, `obj`.
- **Early returns** over nested `if`/`else`.
- **`async`/`await` only** — no raw `.then()` chains.
- Functions do one thing. If a service function needs section comments to be
  followed, split it.

## What exists today

Slice 1 (authentication + multi-company foundation) is built and verified:

| Area | Files |
| --- | --- |
| Models | `models/company.ts`, `models/user.ts`, `models/companyMembership.ts` |
| Auth | `middleware/requireAuth.ts`, `middleware/requireRole.ts`, `lib/token.ts`, `lib/password.ts`, `lib/authContext.ts` |
| Shared | `lib/errors.ts`, `middleware/validate.ts`, `middleware/errorHandler.ts` |
| Stops | `models/transportStop.ts`, `services/stopService.ts`, `schemas/stop.ts`, `controllers/stopController.ts` |
| Cargo operations | `models/loadingRecord.ts`, `models/unloadingRecord.ts`, `services/cargoOperationService.ts` |
| Driver app | `services/driverAppService.ts`, `controllers/driverAppController.ts`, `routes/driverApp.ts`, `schemas/driverApp.ts`, `lib/pin.ts`, `authService.loginWithPin` |
| Tracking | `services/transportEventService.ts` (`latestPositionsFor`, `recordPosition`), `services/trackingService.ts`, `controllers/trackingController.ts`, `routes/tracking.ts`, `scripts/simulateGps.ts` |
| Dashboard | `services/dashboardService.ts`, `controllers/dashboardController.ts`, `routes/dashboard.ts`, `lib/zonedTime.ts` (+ its test) |
| Reports | `services/reportService.ts`, `schemas/report.ts`, `controllers/reportController.ts`, `routes/reports.ts` |
| Assistant | `lib/geminiClient.ts`, `lib/assistantThrottle.ts` (+ its test), `services/assistantTools.ts`, `services/assistantPrompt.ts`, `services/assistantService.ts`, `schemas/assistant.ts`, `controllers/assistantController.ts`, `routes/assistant.ts`, `scripts/assistantPreflight.ts` |
| Blockchain audit | `lib/canonicalEvent.ts` (+ its test), `lib/transportRegistry.ts`, `models/blockchainAnchor.ts`, `services/anchorService.ts`, `schemas/anchor.ts`, `controllers/anchorController.ts`, `contracts/TransportRegistry.sol`, `scripts/deployRegistry.ts`, `scripts/blockchainPreflight.ts` |
| Transports | `models/transport.ts`, `models/transportEvent.ts`, `services/transportService.ts`, `services/transportLifecycle.ts`, `services/transportEventService.ts`, `schemas/transport.ts`, `lib/transportReference.ts` |
| Drivers | `models/driver.ts`, `services/driverService.ts`, `schemas/driver.ts`, `lib/licence.ts` |
| Vehicles | `models/vehicle.ts`, `services/vehicleService.ts`, `schemas/vehicle.ts` |
| Locations | `models/location.ts`, `services/locationService.ts`, `schemas/location.ts`, `lib/pagination.ts` |
| Members | `services/memberService.ts`, `services/invitationService.ts`, `services/companyService.ts`, `models/userInvitation.ts`, `lib/invitationToken.ts` |
| Endpoints | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET|PATCH /api/company`, `GET /api/members`, `PATCH /api/members/:membershipId`, `GET|POST /api/members/invitations`, `DELETE /api/members/invitations/:id`, and the **public** `GET /api/invitations/:token` + `POST /api/invitations/:token/accept` |

- Passwords are **argon2id** via `@node-rs/argon2` (prebuilt, no compiler).
  `User` has a `defaultScope` that excludes `passwordHash`; the login path opts
  in with `User.scope('withPassword')`. Keep it that way.
- Login runs a password verification **even when no user matches**, so a missing
  account and a wrong password cannot be distinguished by timing, and both return
  the same message.
- `npm run seed` creates **two** companies — `northwind` and `meridian` — so a
  missing `companyId` scope is visible immediately. Password: `Password123!`.

### The list contract (established by Locations — copy it)

Every paginated endpoint returns `{ data, meta: { total, page, pageSize,
totalPages } }`, built with `pageMeta()` from `lib/pagination.ts`.
`locationService.listLocations` is the reference implementation.

- **Sortable columns are a whitelist** (`SORTABLE` lookup in the service). A
  client string must never reach `order`.
- **Always append a unique tiebreaker** to `order` (`['id', 'ASC']`). Without it,
  equal sort keys can reshuffle between pages and a row appears twice or never.
- `pageSize` is capped at `MAX_PAGE_SIZE` (100).

### Reading request input

Controllers read parsed input with **`validated<T>(req)`** from
`lib/validated.ts`, never `req.query`/`req.body` directly — Express types
`req.query` as `ParsedQs`, so zod's coerced numbers, booleans and defaults are
invisible to TypeScript there. `validated()` is the **only** place in the
codebase that casts a request payload, and it throws if the route forgot
`validate`. Path params use `pathParam(req, name)`.

Schemas live in `src/schemas/`, not in the route file, so a controller can import
the inferred type without importing the route (routes already import
controllers — that would be circular).

### Vehicle status is partly system-owned

`vehicles.status` carries both availability and lifecycle in one column
(`available` / `assigned` / `maintenance` / `inactive`), matching the PRD's
single list — there is no separate `is_active` flag.

**`assigned` is not user-settable.** `USER_SETTABLE_VEHICLE_STATUSES` excludes
it, and the zod schemas for both create and status-change accept only the other
three. It will be written by transport assignment; if a dispatcher could set it
by hand it would drift out of sync with the transports actually holding the
vehicle.

**A vehicle that is `assigned` refuses status changes** with a 409 ("release it
there first") — moving it to maintenance while a transport holds it would
silently contradict that transport. Apply the same thinking to drivers.

### Money, weights and capacities are DECIMAL strings

`capacity_weight_kg` and `capacity_volume_m3` are `DECIMAL`, which Sequelize
returns as **strings**. Keep them as strings all the way to the UI — never
`Number()` them on the way through, which is the whole reason the column isn't
a float. Input accepts a comma as the decimal separator and normalises to a dot.

### Deactivate, don't delete

`locations` has no delete endpoint: transport stops will reference locations, so
removing a row would orphan history (PRD §9.12). `PATCH /:id/active` is a
separate endpoint from the generic `PATCH` because deactivation is a distinct
action, not just another editable field. Apply the same shape to vehicles
and drivers.

Location **names are unique per company** (`locations_company_id_name_lower_unique`),
checked in the service too so the clash is a clear 409 rather than a raw
constraint error surfacing as a 500.

### Seeders are tracked

`config.cjs` sets `seederStorage: 'sequelize'`, so applied seeders are recorded
in `SequelizeData` and `npm run seed` is safe to re-run. Without it sequelize-cli
tracks nothing and `db:seed:all` re-runs every seeder, failing on the first
unique index it hits.

### Derived values are computed, never stored

`DriverView.licenceStatus` (`valid` / `expiring_soon` / `expired`) is computed from
`licence_expires_on` on every read — a stored flag would be wrong the morning
after it was written. The list filter translates the same rule into a SQL date
range (`lib/licence.ts`), so the filter and the displayed badge can never
disagree. Verified: the three filtered counts sum to the unfiltered total.

### Calendar dates use DATEONLY, and need a real date check

`licence_expires_on` is `DATEONLY`, not `DATE`: a licence expires on a *day*, and
storing an instant would shift it across time zones and report a valid licence
as expired depending on who was looking. Sequelize returns it as a
`'YYYY-MM-DD'` string.

Validate such fields with **`isoDateString`** from `src/schemas/common.ts`. A
format regex plus `Date.parse` is **not enough** — `Date.parse('2029-02-31')`
returns a valid timestamp by rolling into March, so impossible dates reach
Postgres and surface as a 500 instead of a 400. `isoDateString` rebuilds the date
and compares the components back.

### `assigned` is system-managed

Both vehicles and drivers have an `assigned` status that is **excluded from the
zod enum** users can set (`USER_SETTABLE_*_STATUSES`), and the status endpoint
**refuses to move a record that is currently `assigned`** — the transport holding
it owns that release. Letting either be hand-set would guarantee drift from the
transports that actually hold the resource.

Note what is *not* enforced: `setDriverStatus` does not block an expired licence.
That rule belongs to transport **assignment**, where the transport is in hand —
blocking it here would stop an operator recording an accurate status.

### Separate endpoints for the things with rules

`PATCH /api/transports/:id` edits general, schedule and cargo fields only.
`status`, `assignment` and `condition` each get their **own** endpoint, because
each carries rules a blanket update would skip — the transition table, the
conflict check, the required reason. `reference` is not settable at all: it is
generated per company and is the stable human-readable key.

The status endpoint accepts **every** status value in its zod enum on purpose.
Whether the move is *legal* is the transition table's answer, which returns 409
naming the current status. Narrowing the enum would split one rule across two
files.

### Delay and exception are conditions, not statuses

`isDelayed`/`hasException` are booleans on the transport, projected from
`delay_reported`/`delay_cleared` and `exception_reported`/`exception_resolved`
events — exactly like `status` is projected from the event stream. A transport is
`in_transit` **and** delayed simultaneously; verified.

Reporting requires a reason (400 without one); reporting something already
reported is a 409. A terminal transport's conditions are settled and refuse
changes.

### Editing stops at a terminal status

`completed` and `cancelled` transports refuse edits, status changes and condition
changes. The error says what to do instead: record a correction as a new event
(PRD §9.12). Nothing in the codebase updates or deletes a `TransportEvent`.

### Timestamps: the offset is required

`isoDateTime` in `src/schemas/common.ts` rejects `2026-12-10T08:30` — a wall
clock with no offset has no single meaning, and accepting it would silently
resolve to whatever zone the server runs in. The client converts the company-zone
wall clock to UTC before sending. It also reuses the calendar-date round-trip, so
`2029-02-31T08:00:00Z` is a clean 400 rather than a 500.

`decimalString` and `isoDateString` moved into `schemas/common.ts` when transports
became their second consumer — one concrete second use case, not an imagined one.

### Stops: ordered, and served in order

`transport_stops.sequence` is 1-based and **contiguous**; `stopService` owns that
invariant and rewrites it on every add, remove and reorder. The database backs it
with a unique constraint on `(transport_id, sequence)` that is **DEFERRABLE
INITIALLY DEFERRED** — a reorder necessarily passes through states where two rows
share a sequence, and an immediately-checked constraint would reject a valid
final state.

Rules, all verified:

- **Reorder takes the COMPLETE new order**, not a move instruction, so two
  dispatchers dragging rows cannot interleave into a scrambled route.
- **Only `pending` stops may move.** A served stop keeps its sequence, because
  the timeline has already recorded the driver going there.
- **A stop is worked only after the one before it is completed** — otherwise
  "ordered" means nothing and the sequence is decoration.
- **Nothing can be worked before the transport has departed**, checked against
  `actualDepartureAt` (the recorded fact) rather than the planned time.
- A served stop cannot be removed, have its location changed, or be rewound.
- Removing the last stop is refused unless the transport is back in `draft`.
- A new stop must reference an **active** location in the same company. Existing
  stops are never re-checked, which is exactly why locations are deactivated
  rather than deleted.

**Origin and destination are derived, never stored**: the first and last stop at
read time (`summariseRoute`). A denormalised origin would need maintaining on
three code paths and would be wrong the first time one forgot. Lists get them
from `routeSummariesFor`, which is **one query per page** — a hasMany `include`
alongside `limit` duplicates rows and corrupts `count`.

The `originLocationId`/`destinationLocationId` filters are positional (first and
last stop), expressed as a correlated subquery because Sequelize cannot. It is
raw SQL, so both values are escaped **and `company_id` is pinned inside the
subquery** — a filter must never be the thing that widens tenant scope.

### Stop endpoints are nested, and return the whole route

Everything lives under `/api/transports/:transportId/stops`, so the ownership
chain stop → transport → company is verified on every call. `findStop` pins
`id`, `transportId` **and** `companyId`: a stop id from a sibling transport in
the same company resolves to 404, not just one from another tenant.

Every write returns the **entire ordered route**, because add, remove and reorder
all renumber siblings — a response carrying one stop would leave the client
holding stale sequences.

### Loading and unloading are two tables, on purpose

`loading_records` and `unloading_records` are separate (PRD §12 names both
entities) and share their columns exactly, so the §5.4 duration report is a plain
UNION. They are not one table with a type flag because an unloading carries a
**delivery discrepancy** (`damaged` / `missing` / `excess` / `other` plus
required notes) that a loading has no concept of.

- **One record of each kind per stop**, enforced by a unique index on
  `transport_stop_id`. A `both` stop therefore has at most one loading and one
  unloading. An interrupted-and-resumed operation is a correction, not a second
  row.
- **`completed_at IS NULL` means open.** Two states need no status column, and an
  open operation is what blocks its stop from being marked served.
- `responsible_user_id` is NOT NULL with ON DELETE RESTRICT — PRD §4.7 says to
  preserve responsible-user information, so nulling it would destroy the thing
  the column exists for.
- The **responsible employee is not necessarily the actor**: a dispatcher logs
  what a warehouse operator did. The record keeps the employee, the event keeps
  the actor (PRD §9.11), and a user outside the company is a 404.
- Quantity and weight mirror the transport's cargo columns, so planned and actual
  compare without conversion. `durationMinutes` is **derived on read**, never
  stored.

### Where a cargo operation may be recorded

`assertStopCanHoldOperation` in `stopService`, and the rules are not obvious:

- **The stop type decides the kind.** `allowedOperationsFor(stopType)` in
  `transportLifecycle.ts` is the single definition — the service guard refuses
  anything else and `StopView.allowedOperations` hands the same list to the UI,
  exactly like `allowedTransitions`. Without this, `pickup`/`delivery` would be
  decoration.
- **The origin is loaded before departure.** PRD §5.1 records loading (steps 3-4)
  *before* departure is confirmed (step 5), so the first stop of a transport that
  has not left yet is a legitimate place to load. Every other `pending` stop is
  refused — the truck has not got there.
- **A vehicle must be assigned**: there is nothing to load onto otherwise.
- Starting work on an `arrived` stop advances it to `in_progress` and appends
  `stop_in_progress`, because that is precisely what the status means. The guard
  asks the stop machine (`allowedStopTransitions`) rather than naming statuses,
  so a `pending` origin stop is correctly left alone and no illegal state is
  reachable.
- **A stop cannot be completed with an operation still open** — a driver does not
  leave mid-unload, and a record with no finish time makes the duration report
  meaningless.
- The transport row is locked (`LOCK.UPDATE`) before an operation write, so two
  operators recording at one stop serialise instead of colliding on the unique
  index as a raw 500. Verified: 6 simultaneous starts give one 201 and five 409s.

### Cargo operations: start and completion, and no amend

`POST .../stops/:stopId/loading` starts one; `POST .../loading/completion`
finishes it, which is when the measurements and the confirmation are known. The
start call also accepts `completedAt`, recording a finished operation in one
request — the normal case for a dispatcher writing up yesterday's run.

There is deliberately **no amend and no delete**. PRD §4.7 asks for the record,
not for editing it, and an operation that was recorded as done is the kind of
history §9.12 protects. A completed operation refuses re-completion with a 409
that says to record a correction as a new event. Add amend as its own slice if
the need turns out to be real.

Operations are **not exposed by their own GET**: they come back embedded in every
`StopView`, so one route load gives the detail page everything, and each write
returns the whole updated route like the other stop endpoints.

### Member and invitation rules (slice 2)

- **Invitations store only a SHA-256 hash** of the token; the raw token is
  returned exactly once, in the `inviteUrl`, and never persisted or logged.
  Single-use, 7-day expiry, and `peek`/`accept` return the **same 404** for
  expired, revoked, accepted and non-existent links so the endpoint can't probe.
- **Accepting an invite never touches an existing user's password.** If the email
  already has an account, acceptance only grants a membership — otherwise holding
  an invite to someone's address would be an account takeover.
- Self-protection: an admin cannot change their own role or deactivate their own
  membership. Those two rules are what actually keep a company from losing its
  last admin — the explicit "last active admin" check in `memberService` is
  defensive depth and is currently **unreachable** through `PATCH /api/members`,
  because reducing admins to zero always requires a self-edit. Keep it: it
  becomes reachable the moment member-removal-by-another-admin or platform-admin
  management exists.
- `company.slug` is **not** updatable — it is the stable key.
- Login resolves the user's **oldest active membership**. A user may hold several
  (accepting a second invite adds one); a company switcher would just issue a new
  token, with no schema change.

## Blockchain anchoring — an independent layer, not a lifecycle step

Important `TransportEvent` rows get a keccak256 digest published to a Solidity
`TransportRegistry` on Ethereum Sepolia, so a company can show that a record has
not been altered since it was anchored. **Hashes only** reach the chain: no
cargo, coordinates, driver, company or transport detail, ever.

**Nothing in the lifecycle calls it.** `transportService`, `stopService` and
`cargoOperationService` contain zero references to it, and
`BLOCKCHAIN_ENABLED=false` (the default) leaves every operation working
unchanged. A background sweep in `anchorService.startAnchorWorker` looks for
anchorable events that have no anchor row and queues them. That is what makes
"a failed transaction must never block a transport operation" structural rather
than a `try/catch` someone can forget — there is no call site to fail at.

- **`lib/canonicalEvent.ts` is frozen.** Every anchor on chain is a digest of
  its output, so a change there makes past anchors unverifiable: the chain still
  holds the old digest and we can no longer re-derive it, which turns an honest
  record into one indistinguishable from a tampered one. A format change is a
  **new `ANCHOR_PAYLOAD_VERSION`** and a new branch, never an edit to the old
  one. `canonicalEvent.test.ts` pins a golden digest as the tripwire — if it
  fails, do not update the constant.
- **Keys are sorted, because `metadata` is JSONB.** Postgres does not return the
  key order it was given, so `JSON.stringify` would make the digest depend on
  storage rather than data. Arrays keep their order: there, order *is* data.
  `isPlainObject` checks the prototype, not `typeof` — a `Date` has no own keys
  and would otherwise serialise as `{}`, a silently wrong digest.
- **Hash from a fresh DB read**, never from the in-memory object that was just
  written. The sweep does this naturally by querying the event back.
- **The digest is stored, not derived on read.** Verification recomputes from the
  event and compares against both the stored column and the chain: recomputed ≠
  stored is a row that changed after anchoring, which is the whole point, and a
  computed-on-read column could never reveal it.
- **On-chain identifiers are company-salted hashes** (`transportRef`,
  `eventRef`), so tenant isolation holds on a public chain where no `WHERE`
  clause is checking. No secret salt: a v4 UUID is already unguessable, and a
  lost salt would make every past anchor unverifiable.
- **The sweep crosses tenants on purpose** — it is the platform submitting for
  every company, returns nothing to anyone, and is the documented exception to
  the background-job rule. Both request paths (`listTransportAnchors`,
  `verifyAnchor`) take `companyId` first and scope every query.
- **`AlreadyAnchored` is not a failure.** After a crash between sending a
  transaction and storing its hash, the retry reverts with it; the service reads
  the contract and confirms the row from chain data instead of marking a good
  anchor broken. The transaction hash is lost in that case, the proof is not.
- **`last_error` is sanitised** by `safeChainError`. ethers puts the request URL
  into some errors and that URL embeds the Alchemy API key, so an unfiltered
  message would persist a credential and later render it in the UI.
- **Submissions are serial**, one row at a time from one wallet, which is what
  keeps nonces trivial. No batching, no job queue, no backoff curve — an
  `attempts` counter with a cap of 5.
- **Milestones only** (`ANCHORED_EVENT_TYPES`): departures, arrivals, a stop
  served, cargo completed, delays/exceptions raised and cleared, and reaching a
  terminal status. Intermediate status changes, planning edits, assignments and
  the `*_started` halves of cargo operations are not anchored — they stay in the
  timeline, which is the record; anchoring is for the facts a dispute turns on.
  Reaching `completed` has **no event type of its own** (it is `status_changed`
  with `toStatus: 'completed'`), so `TERMINAL_STATUS_CLAUSE` catches it by
  status rather than by type — sturdier, since it does not depend on which of
  two event types a writer chose.
- There is **no endpoint that creates, retries or deletes an anchor**. The sweep
  owns what gets published, so no request can bend the trail. Reads are open to
  viewers: checking a record has not been altered is what a read-only auditing
  role is for.

Deploy once per network with `npm run blockchain:deploy -w backend` (solc +
ethers, ~70 lines, deliberately not a Hardhat project), and check configuration
with `npm run blockchain:preflight -w backend`, which prints only non-secret
facts. `assertExpectedChain` refuses to submit unless the RPC answers for
`BLOCKCHAIN_CHAIN_ID` — that is the guard that stops a copy-pasted mainnet
endpoint from spending real ETH.

The contract is immutable with a single authorised submitter and no
upgradeability: a registry that can be changed afterwards undermines the only
thing it is for. If the wallet is lost, past anchors stay verifiable (each row
records its own `contract_address`) and recovery is to deploy a fresh registry.

**Say the caveat whenever this is presented:** the chain proves anchored data
has not been altered since. It does not prove the real-world event happened.

## Positions are events, not a column

A GPS fix is a `TransportEvent` with `source: 'gps'`, `latitude`/`longitude` and
no `userId` — the same row a manual update writes, which is what step 10 was
there to prove. The transport carries `lastPosition` as a **projection**, read
with a `DISTINCT ON (transport_id)` query (`latestPositionsFor`), so a list of
transports costs one extra query rather than one per row.

- **`position_reported` is excluded from the timeline by default.** A 5-second
  feed produces thousands of rows that would bury the operational history they
  share a table with. `listTransportEvents` filters them out, counts them as
  `meta.hiddenPositions`, and takes `includePositions` to show them. The history
  is filtered in the **view**, never in the table.
- **`recordPosition` forces `userId` to null for a GPS source** and requires one
  for a manual source. The actor rule (PRD §9.11) is about manual actions; a
  telematics box is not an actor.
- `npm run gps:simulate` is a development script. It reads each stop's
  coordinates from its `Location` and walks the transport's WHOLE ordered stop
  list, one leg at a time — a route that cut straight from first stop to last
  would show the truck driving past the stop it is on its way to serve. The
  old city lookup survives only as a fallback for a database whose locations
  have no coordinates yet.
- **Legs are straight lines, and the UI says so.** There is no routing service
  here, so the track between two stops is the great-circle shortcut. Drawing a
  plausible curve instead would have the simulator, and then the map, assert a
  route nobody computed.

## The live fleet map: `GET /api/tracking/fleet`

Added after the §13 build order, on top of step 10 (tracking) and step 11
(dashboard). It returns every transport whose status is in `ACTIVE_STATUSES`,
with its last position and its ordered stops.

- **It is NOT part of `GET /api/dashboard`.** The dashboard is eleven queries
  describing one moment and the UI polls it every 30 seconds; the map wants a
  small payload every 5, matching the rate positions are actually written at.
  Folding them together buys either a sluggish map or twelve dashboards a
  minute.
- **`ACTIVE_STATUSES` moved into `transportLifecycle.ts`** when the map became
  its second consumer. The dashboard's "active" count and the set of trucks on
  the map have to mean the same thing — an operator reading "5 active" above a
  map with four trucks has no way to tell which number is wrong.
- **Stops without coordinates are omitted from the route, not from the app.**
  The stop list on the transport page stays complete; only what can be drawn
  is sent.
- **Transports with no position are returned anyway and counted in
  `unlocated`.** A map that quietly shows four of seven trucks is worse than
  one that says three are missing.
- Three queries, no pagination: a fleet is tens of vehicles. There are no
  query parameters either — a client that could narrow the result could only
  hide trucks from the person watching.
- Readable by **every role**, like the dashboard and the reports.

### `locations.latitude/longitude`

Nullable `DECIMAL(9,6)`, matching `transport_events` exactly so a stop and a
position are the same kind of number. Added for the map; PRD §4.6 does not ask
for them.

- **There is no geocoder.** A coordinate is typed in or left blank, and a
  location without one is a perfectly good location that is simply absent from
  the map.
- **They travel as a pair**: both, neither, or both null to clear. A partial
  update that set only a latitude would leave a point on the prime meridian.
  Checked in zod so it is a 400, and in the database
  (`locations_coordinates_paired_check`) because the seeder and the simulator
  write through the model rather than through a request.
- Range CHECKs back the zod bounds for the same reason. A latitude of 450 is a
  typo, not a rounding problem.
- `coordinate()` in `schemas/location.ts` does NOT reuse `decimalString`: that
  one rejects a leading minus and allows 3 decimal places, which is right for a
  weight and wrong for a coordinate — the southern and western hemispheres are
  negative, and 3dp is a ~110m error.

## The dashboard is one request, and its "today" is the company's

`GET /api/dashboard` returns every metric, both charts, three transport tables
and the activity list together. Eleven queries in one `Promise.all` rather than
eleven endpoints: a dashboard assembled from separate requests shows numbers
from different moments, and the first one a user notices is the pair that
disagree.

**`completedToday` uses `dayRangeIn(company.timezone)`** from `lib/zonedTime.ts`,
not a UTC day. For a Sarajevo company between 23:00 and midnight local, a UTC
"today" is yesterday — the transport an operator just finished would be missing
from the count they are looking at. The helper derives the day's end from the
next calendar date rather than adding 24 hours, so a DST day is 23 or 25 hours
long; both transition days are covered by its tests.

`delayed` excludes terminal transports, and `delayedTransports` applies the same
filter — a table that disagrees with the metric above it is worse than no table.

## Reports: one endpoint, seven questions

`GET /api/reports/:report` serves all seven §5.4 reports. They ask different
questions of the same operational data with the **same filter set**, so the
report name is a path parameter and `reportService` is one file of short
functions, not seven endpoints.

- **Each report returns its own `columns` and `summary`.** The frontend renders
  what it is given, so an eighth report is a backend-only change. Summary
  statistics arrive **pre-formatted as strings** — the backend already knows
  whether a number is a count, a percentage or a duration.
- **The date range applies to a different column per report**, named in
  `dateField` and displayed: "between these dates" means the delivery's
  `completedAt` for a delivery and the event's `occurredAt` for a delay.
  Reusing one column everywhere would silently answer a different question.
- **Merge a range into a sibling condition on the same key, never spread it
  beside one.** `{ completedAt: { [Op.ne]: null }, ...range(q, 'completedAt') }`
  *replaces* the not-null check. It happens to be harmless — a range excludes
  nulls anyway — which is exactly why it would never have been noticed. Use
  `rangeOps()` and merge the operators.
- **Reports are capped at 500 rows, not paginated**, and say `truncated: true`
  when the cap bit. A report is read whole; sorting one page of a delay report
  tells an operator nothing. But a prefix presented as a total is a lie, so the
  cap is reported rather than hidden.
- **Utilisation lists every vehicle, including the unused ones.** A report that
  shows only vehicles that were used cannot answer the question it exists for.
- **Every filter reaches a record through `required: true` on the transport
  join.** Without it Sequelize emits a LEFT JOIN and the `where` filters
  nothing — including the `companyId` in it.
- Reads are open to **every role**: a Viewer's job is tracking and reports.

## Tests — Vitest + Supertest, against a real database

`tests/` holds the suite, mirroring the code: `lib/` for pure units,
`services/` for business rules, `controllers/` for whole HTTP requests through
the real `createApp()`. `tests/README.md` is the working guide; the rules that
matter when changing anything:

- **The suite runs against `aether_test`, never the development database.**
  `vitest.config.ts` sets `DB_NAME`, and `connectTestDatabase()` refuses to run
  unless the name ends in `_test`. Each test FILE truncates every table, so no
  file inherits another's rows. `npm run test:prepare` creates and migrates it.
- **Every test creates its own tenant** (`createTenant()`). All operational data
  is company-scoped, so two tests cannot see each other's rows — the suite needs
  no truncation between tests and no ordering, for the same reason the
  application is safe.
- **Arrange with factories, act through the real code.** Factories write through
  the models; arranging state by calling the service under test would make a
  test fail for two reasons at once, and would break every test that merely
  needed a transport to exist whenever a lifecycle rule changed.
- **Assert both directions.** Every rule gets a test that it ALLOWS the valid
  case and a test that it REFUSES the invalid one with the exact status: 400
  shape, 401 anonymous, 403 wrong role, 404 missing-or-another-tenant's, 409
  business rule. A rule with no test proving it refuses can be deleted without
  anything turning red.
- **404 is asserted explicitly, and `not.toBe(403)` with it.** A 403 would
  confirm the record exists, which is itself the leak.
- `controllers/tenantIsolation.test.ts` sweeps every tenant-scoped endpoint in
  one place rather than trusting each resource's suite to have remembered. Add
  new endpoints to its tables.
- **No test may reach the network.** The chain credentials are blanked in
  `vitest.config.ts`: `BLOCKCHAIN_ENABLED=false` alone is NOT enough, because
  `buildRegistry()` gates on the presence of credentials, not on that flag —
  deliberately, so an existing anchor stays verifiable while the writer is
  paused.
- **`typecheck` covers the tests too** (`tsconfig.test.json`). Tests that run
  but do not typecheck are tests that have drifted from the signatures they
  claim to exercise — which is exactly how they were found the first time.

Two rules the suite discovered and now protects:

- **Never `Promise.all` queries that share a transaction.** They run on one pg
  connection, so they are queued rather than parallel, and pg deprecates it
  (removed in pg@9). `resequence` and the cargo-operation reads are sequential
  for this reason.
- **A default of `new Date()` is not a safe stand-in for a caller's timestamp.**
  `openOperation` read the clock AFTER the caller built `completedAt`, so
  "record this as finished now" failed the ordering check by milliseconds,
  nondeterministically.

```bash
npm run test -w backend          # once
npm run test:watch -w backend    # re-run on change
npm run test:prepare -w backend  # create + migrate aether_test
```

## Already true in this codebase

- **ESM + NodeNext.** Relative imports must carry the `.js` extension even though
  the source is `.ts` — `import { env } from './env.js'`. This is not a typo.
- `src/env.ts` is the only module that touches `process.env`. Add a key to its zod
  schema (and to `.env.example`) before using it; the server exits at boot on a bad
  env rather than failing mid-request.
- `src/db/index.ts` owns the one `Sequelize` instance. Register every new model in
  `initModels()` and declare associations there, after all models exist.
- `src/db/config.cjs` is for **sequelize-cli only** (migrations/seeders). It stays
  CommonJS on purpose. Keep it reading the same env vars as `src/db/index.ts`.
- Models use `underscored: true`, so `companyId` in JS is `company_id` in Postgres.
- Auth tokens travel in **httpOnly cookies**, so CORS runs with
  `credentials: true` and `CORS_ORIGIN` must be an exact origin — never `*`.

## The operations assistant: `POST /api/assistant/ask`

Slice 15, and an addition to the PRD. One endpoint, one question, one answer.
`ASSISTANT_ENABLED=false` by default, so the API boots and every module works
with none of this configured.

**Gemini never reaches the database and never reaches a route.** The loop in
`assistantService.ask` sends the question plus the tool DECLARATIONS; the model
replies with either text (done) or JSON naming a function; this module decides
whether to run it, runs it locally against the tenant-scoped service, and sends
the result back. A function call is a request for work, not the work.

`assistantTools.ts` holds the six tools and **must contain no business logic**,
for the same reason `driverAppService` does not: a question about what is
delayed and the dashboard's delayed count have to come from one implementation,
or they will disagree and nobody will know which is right.

The four guards, none of which is a prompt instruction:

- **No tool declares a `companyId`.** `buildTools(companyId)` closes over the
  session's value and passes it first to services that already require it. The
  model has no parameter in which to name a tenant; a hallucinated UUID from
  another company hits `WHERE company_id = <ours>` and comes back empty. Tested
  in `assistantService.test.ts` by having the stub model ask for one explicitly.
- **No write tool is declared.** The absence IS the enforcement. The timeline is
  append-only, so a hallucinated write could not be undone. A test asserts
  there are exactly six tools and every name starts `list_`, `get_` or `run_`.
- **Results go through an output allowlist**, projected field by field rather
  than spread from a view — so a column added to `DriverView` later does not
  silently start travelling to Google. `phone`, `email`, `licenceNumber`,
  `notes` and every cargo field are withheld, and a test asserts it.
- **`requireOfficeRole`.** Six digits is enough for "I have arrived at stop 2"
  and nowhere near enough for free-text querying of the operation. The
  `tenantIsolation` sweep includes this endpoint in its driver-refusal table.

Other decisions worth not relitigating:

- **The model is not trained or tuned, and there is no RAG.** Fine-tuning puts
  data in weights that every tenant shares — a cross-tenant leak with no WHERE
  clause to add, and stale the moment a truck moves. Embeddings are wrong too:
  this is live relational data, not a document corpus.
- **`MAX_STEPS = 6`** caps the tool loop. It is a quota guard, not a
  correctness one: a model that keeps asking for one more tool would otherwise
  spend the day's allowance on one question. Running out is a **504**, not a
  synthesised answer from partial results. Six because "where is Lukas Gruber
  right now?" asked for three tools in three separate turns — four calls, which
  exactly hit an earlier cap of four. The cap has headroom over the worst case
  observed rather than matching it.
- **Echo the model's turn back VERBATIM** (`response.candidates[0].content`),
  never parts rebuilt from `response.functionCalls`. The obvious implementation
  rebuilds them, and Gemini 3.x answers **400 "Function call is missing a
  thought_signature in functionCall parts"**: the signature lives on the Part,
  not on the FunctionCall, so `{ functionCall: call }` silently drops it. This
  shipped green because the test stub returned only `functionCalls` — a stub
  missing a field the real response carries is a stub that tests the stub. The
  stub now populates `candidates` with signatures and a test asserts they
  survive the round trip.
- **An upstream 503 is mapped to 502, not passed through.** This service's own
  503 means `ASSISTANT_ENABLED` is false, and the panel renders that as
  instructions to edit `.env`. Google answers `503 UNAVAILABLE` whenever the
  free-tier model is overloaded — routinely — so passing it through would tell
  someone to reconfigure a deployment that is already configured. It gets its
  own "busy, try again in a moment" message, because the user's next move is
  simply to ask again.
- **A delay flag stays set after a transport completes**, so filtering on
  `delayed: true` alone also returns finished journeys. The dashboard's delayed
  metric excludes terminal transports, so an assistant answering from the bare
  flag would name a delayed transport directly above a tile reading zero. The
  tool description and the prompt both say so, and the model now combines the
  flag with the under-way statuses.
- **A tool that throws returns its message to the MODEL**, not to the client.
  "Driver not found" is a useful fact for writing an answer, and a 404 from a
  hallucinated filter should not look like an outage. Only an `AppError`'s
  message is passed on — anything else is logged and replaced, so an internal
  message never reaches Google.
- **`AssistantThrottle` refuses BEFORE the first call**, reserving the two
  requests a question costs. Spending the first with no budget for the second
  burns quota to produce nothing. Rolling 60-second and 24-hour windows, because
  Google's reset moment is not ours to know — a rolling day can only refuse
  early, never over-grant. It is **in-process**, so a second API instance would
  believe it owned the whole budget; the backstop is that Google answers 429 and
  `callGemini` maps it through unchanged.
- **The throttle is process-wide state** and therefore the one piece a test
  cannot get a fresh copy of. `throttle.reset()` exists for the suite, which
  calls it in `beforeEach` — without it a file of fifteen tests exhausts the
  real minute ceiling and the later ones fail on a 429 that says nothing about
  the code under test.
- **No conversation history.** One question, one answer. Threads need a
  tenant-scoped table and a migration, and the questions this answers are
  self-contained. Add it as its own slice if follow-ups turn out to be how
  people use it.
- **POST, although it only reads.** A question is free text up to 500
  characters; as a query string every proxy in between would log it in full,
  and it must never be cached — the same question an hour later has a different
  answer.
- **The system instruction lives in `assistantPrompt.ts`**, version-controlled
  beside the tools it describes, never in AI Studio. Nothing in it is
  load-bearing for security; it is entirely about being useful and honest.

### The free tier is a privacy constraint, not just a quota

On Google's free tier, content is used to improve their products and may be read
by human reviewers. Every prompt here carries a customer's operational data, so
**the free tier is for development against the seeded demo companies only.** Real
tenants need a linked billing account, where the paid-tier terms apply. Check
the current terms at ai.google.dev/gemini-api/docs/pricing before enabling it.

Quota drives the model choice: free-tier Flash allows **20 requests a day**,
Flash-Lite **500**, and one question costs at least two. Hence
`gemini-3.5-flash-lite` and ~200 questions a day **shared across all tenants**,
because the quota is per Google project. A per-company allowance is the right
answer once the ceiling is money rather than a hard stop.

### Verifying the configuration

`npm run assistant:preflight -w backend` prints whether a key is set, lists the
models that key can actually reach, says whether `GEMINI_MODEL` is one of them,
and makes one real request. It prints no secrets. This exists because the model
ID is the one thing unverifiable from the source — Google renames and retires
models on its own schedule, and a wrong ID is a 404 at the first question rather
than at boot.

**No test reaches Google.** `vitest.config.ts` sets `ASSISTANT_ENABLED=true` with
a placeholder key so the routes are genuinely exercised, and
`tests/helpers/setup.ts` installs a client that **throws on any call**. A test
that exercises the assistant without `stubGemini()` fails loudly instead of
dialing out. A fake key alone would not do it — a fake key still makes a request.

## Commands

```bash
npm run dev            # tsx watch
npm run typecheck      # tsc --noEmit
npm run build          # tsc -> dist/
npm run migration:new -- add-transports   # create a migration
npm run migrate        # apply pending migrations
npm run migrate:undo   # roll back the last one
npm run migrate:status # show what's applied
npm run seed           # run seeders
npm test               # vitest, against aether_test (see tests/README.md)
npm run test:watch     # vitest in watch mode
npm run test:prepare   # create + migrate the test database

npm run gps:simulate           # dev-only: GPS fixes every 5s for moving transports

npm run assistant:preflight    # is the Gemini config usable? prints no secrets

npm run blockchain:preflight   # is the chain config usable? prints no secrets
npm run blockchain:deploy      # compile + deploy TransportRegistry.sol
```

Migrations and seeders are plain **CommonJS `.js`** files (no build step) in
`migrations/` and `seeders/`. Each of those folders holds a one-line
`package.json` (`{"type":"commonjs"}`) that overrides the backend's
`"type": "module"` — without it, `module.exports` in a generated migration throws
`ERR_REQUIRE_ESM`. Don't delete those files. Every migration needs a working `down`.

## The driver app's API: `/api/driver/*`

Slice 14. Four routes — `GET /work`, `PATCH /transports/:id/status`,
`PATCH /transports/:id/stops/:stopId/status`, `POST /transports/:id/condition` —
and that is the complete list of what a driver can do.

**`driverAppService.ts` contains no business rules and must not grow any.**
Every action delegates to `transportService` / `stopService`, which own the
transition table, the served-in-order rule, the row locks and the event writes.
A driver confirming an arrival and a dispatcher recording the same arrival have
to be the same operation, or the two screens drift and the timeline records
which UI was used rather than what happened.

What the file is actually for is **a second scoping axis**:

- Everywhere else, `companyId` in the WHERE is the whole boundary. Here it is
  not — a driver must not see a **colleague's** run either. Every query is
  scoped by `companyId` AND `driverId`, and the driver id is resolved from the
  session's `userId`, never accepted from the request.
- Both failures return **404**: another tenant's transport and a colleague's
  are indistinguishable to the caller. A 403 on the second would confirm the
  transport exists and that someone else drives it.
- `controllers/tenantIsolation.test.ts` sweeps this axis alongside the
  cross-tenant checks, because no other test in the suite would catch it.

Other decisions worth not relitigating:

- **`DRIVER_SETTABLE_STATUSES` is an allowlist narrower than the lifecycle
  table.** The table says what is *legal*; this says whose business it is.
  `cancelled` is excluded because cancelling is a commercial decision and
  writes a terminal status — a driver who cannot continue reports an
  exception and a human decides. `draft`/`planned`/`ready_for_dispatch`/
  `dispatched` are planning, which is the office's job. Rejected as a **400**
  at the zod edge, deliberately unlike the office status endpoint, which
  accepts every value and lets the transition table answer 409.
- **A driver reports a condition but cannot clear one.** `report_delay` and
  `report_exception` only. Reporting is the observation of the person who is
  there; declaring it over needs the customer commitment the office can see.
- **Every handler returns the driver's WHOLE work view.** A stop change
  cascades into the transport's status, which stop is next and which buttons
  are legal. One round trip, one coherent answer — on the connection least
  able to afford a second.

### A `Driver` is a resource; a `User` is an account

`drivers.user_id` is nullable and stays that way. A driver record with no
login is a perfectly good driver — the same shape as `locations.latitude`.

- **The PIN lives on `users`** (`pin_hash`, `pin_failed_attempts`,
  `pin_locked_until`), and `pin_hash` is excluded by `User`'s default scope
  exactly like `passwordHash`. The login path opts in with
  `User.scope('withPin')`.
- **`loginWithPin` resolves ONLY a `driver` membership.** This is the rule the
  separate endpoint exists for: six digits is fine for "I have arrived at stop
  2" and nowhere near enough to guard company settings. An office account
  reaching it is treated exactly like a wrong PIN, which also stops it being
  used to discover who the admins are. Tested by giving an admin a PIN and
  confirming it still fails.
- **The lockout is part of the feature, not a later hardening pass.** A
  6-digit PIN is 1,000,000 combinations; argon2id makes each guess expensive
  but only the 5-attempt lock makes it bounded. Attempts are counted **only
  against an account that exists and has a PIN** — incrementing on an unknown
  email would let anyone lock out any address they could guess, turning the
  protection into the attack.
- **Obvious PINs are refused at registration** (`123456`, `000000`, …). With
  five attempts those are exactly the five guesses a lockout cannot defend
  against.
- **A driver account has no usable password.** `password_hash` is NOT NULL, so
  registration writes a hash of 48 random bytes nobody knows. Password login
  is cryptographically unavailable rather than disabled by a flag.
- **Driver accounts come from a SEEDER, and nothing else.**
  `seeders/*-demo-driver-logins.js` writes the user, the `driver` membership
  and the `drivers.user_id` link together — all three are required, and a
  seeder is the only thing that writes all three. There is deliberately **no
  endpoint that mints a driver credential**: no invitation, no
  self-registration, no admin-set PIN. `tests/controllers/driverAccounts.test.ts`
  asserts the absence, so a credential-minting path cannot reappear unnoticed.
- **`driver` is excluded from the office invitation role enum**
  (`OFFICE_ROLES` in `routes/members.ts`). A `driver` membership with no linked
  driver record could sign in and see nothing, so that screen must not be able
  to create one.
- `DRIVER_APP_ORIGIN` exists purely for **CORS** — the driver app is a second
  origin. Neither origin is ever `*`, because the session cookie requires
  `credentials: true`.
