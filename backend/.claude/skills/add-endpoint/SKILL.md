---
name: add-endpoint
description: Use when adding or changing a backend REST endpoint — covers the
  route, zod validation, role check, controller, tenant-scoped service, and error
  handling. Triggers on "add an endpoint", "new route", "expose X over the API",
  "POST /transports", "list vehicles". Not for schema changes (use db-migration)
  and not for status/event writes (use transport-event).
---

# Add an endpoint

Layering is `routes → controllers → services → models`, one direction only. Full
rules are in `backend/CLAUDE.md`; this is the procedure.

## 0. Check scope first

Does this serve the core transportation workflow in `docs/PRD.md`? If it edges
into inventory, product catalogs, warehouse stock, production, or general ERP,
stop and ask — that is explicitly out of scope (PRD §12).

If the endpoint changes a transport's state, use the **`transport-event`** skill
instead; it covers transitions, events, and locking.

## 1. Schema first

If it needs a new table or column, run the `db-migration` skill before writing
route code. Model and migration must exist before the service.

## 2. Schema — `src/schemas/<resource>.ts`

Request schemas live in their own module, **not** in the route file, so the
controller can import the inferred type without importing the route (routes
already import controllers — that would be circular).

```ts
import { z } from 'zod';

import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../lib/pagination.js';

export const listTransportsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    search: z.string().trim().max(120).optional(),
    status: transportStatus.optional(),
    // Whitelisted here AND in the service — never interpolate a client string
    // into `order`.
    sort: z.enum(['reference', 'plannedDepartureAt', 'createdAt']).default('createdAt'),
    direction: z.enum(['asc', 'desc']).default('desc'),
  }),
});

export type ListTransportsRequest = z.infer<typeof listTransportsSchema>;
```

Query params arrive as strings, so **everything in `query` coerces**.

**Note what is never in a schema: `companyId`.** It comes from `authOf(req)`.
Accepting it at all is the bug.

## 2b. Route — `src/routes/<resource>.ts`

Path, method, middleware, validation. No logic.

```ts
export const transportRouter = Router();

transportRouter.use(requireAuth);

// Role gate per action, not just authentication (PRD §9.2).
const canWrite = requireRole('company_admin', 'dispatcher');

transportRouter.get('/', validate(listTransportsSchema), transportController.list);
transportRouter.post('/', canWrite, validate(createTransportSchema), transportController.create);
```

Mount it in `src/app.ts` under `/api`.

## 3. Controller — `src/controllers/<resource>Controller.ts`

Translate HTTP to domain and back. One service call. No `try/catch` — Express 5
forwards rejections to the error middleware.

Read the parsed payload with **`validated<T>(req)`**, not `req.body`/`req.query`
directly: Express types `req.query` as `ParsedQs`, so zod's coerced numbers,
booleans and defaults are invisible to TypeScript there. `validated()` is the
single place that casts, and it throws if the route forgot `validate`.

```ts
export async function list(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { query } = validated<ListTransportsRequest>(req);

  // Lists return the envelope as-is: { data, meta }.
  res.json(await transportService.listTransports(companyId, query));
}

export async function create(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<CreateTransportRequest>(req);

  res.status(201).json({ data: await transportService.createTransport(companyId, userId, body) });
}
```

Use `pathParam(req, 'id')` for path params — Express types them as
`string | string[]`.

## 4. Service — `src/services/<resource>Service.ts`

All the logic. **`companyId` is the first parameter, always**, and it goes in the
`WHERE` — not into an `if` after the fetch.

```ts
export async function getTransport(companyId: string, transportId: string) {
  const transport = await Transport.findOne({
    where: { id: transportId, companyId },
    include: [{ model: TransportStop, as: 'stops' }],
    order: [[{ model: TransportStop, as: 'stops' }, 'sequence', 'ASC']],
  });

  if (!transport) throw new AppError(404, 'Transport not found');
  return transport;
}
```

**Every referenced id must be verified as same-company** (PRD §9.3) — vehicle,
driver, location, stop:

```ts
const vehicle = await Vehicle.findOne({ where: { id: vehicleId, companyId } });
if (!vehicle) throw new AppError(404, 'Vehicle not found');
```

Skipping this lets company A attach company B's vehicle to its transport.

Business rules go here — shape is already checked by `validate`:

```ts
if (vehicle.status !== 'available') {
  throw new AppError(409, 'Vehicle is not available');
}
await assertNoConflictingAssignment(companyId, { vehicleId, driverId, window }, tx);
```

**Assignment conflicts** (PRD §9.4): before assigning a vehicle or
driver, confirm it has no overlapping assignment on a non-terminal transport in
the same company. Check inside the assignment's transaction and return `409`
naming the conflict.

**Ordered stops**: `sequence` is meaningful. Validate it is contiguous from 0 with
no duplicates, and always read stops back ordered.

## 5. List endpoints

Every list follows the same contract — `src/services/locationService.ts` is the
reference implementation to copy.

- **Envelope**: `{ data, meta: { total, page, pageSize, totalPages } }`, built
  with `pageMeta()` from `lib/pagination.ts` and `findAndCountAll`.
- **Search**: `Op.iLike` across the fields a user would actually type.
- **Filter**: by the enum/boolean columns the screen exposes.
- **Sort**: map the client's `sort` value through a `SORTABLE` lookup object in
  the service. Never interpolate the raw string.
- **Stable tiebreaker**: always append a unique column (`['id', 'ASC']`) to
  `order`. Without it, rows with equal sort keys can reshuffle between pages, so
  a record appears twice or not at all while paging.
- **Cap `pageSize`** at `MAX_PAGE_SIZE` (100).

A company's transport history will not stay small. An unbounded list is a bug.

## 6. Response shape

| Case | Response |
| --- | --- |
| Read / update | `200` `{ data }` |
| Create | `201` `{ data }` |
| Delete, no body | `204` |
| List | `200` `{ data: [...], meta: { total, page, pageSize } }` |
| Validation failure | `400` `{ error }` — from `validate` |
| Not signed in | `401` `{ error }` — from `requireAuth` |
| Signed in, role not permitted | `403` `{ error }` |
| Missing, or another tenant's | `404` `{ error }` — never confirm existence |
| Conflict: rule, transition, assignment | `409` `{ error }` |

## 7. Verify

```bash
npm run typecheck --workspace backend
curl -i localhost:4000/api/transports            # expect 401 with no cookie
curl -i -b cookies.txt localhost:4000/api/transports
```

**Then prove the isolation.** Sign in as company A, request a company-B record by
id, and confirm `404`. An endpoint whose tenant scoping has not been tested is not
finished.

## Checklist

- [ ] In MVP scope per `docs/PRD.md`
- [ ] `companyId` from `authOf(req)` only — never body, query, params, or a zod schema
- [ ] Schema in `src/schemas/`, read in the controller via `validated<T>(req)`
- [ ] `companyId` is the service's first parameter and is in every `WHERE`
- [ ] Every referenced id verified as same-company
- [ ] No `findByPk` on a tenant-scoped model
- [ ] Role enforced for the action, not just authentication
- [ ] zod schema on the route; service checks only business rules
- [ ] Assignment conflicts checked for vehicle/driver
- [ ] Lists paginated with `{ data, meta }`, sorts whitelisted, stable tiebreaker
- [ ] Errors thrown as `AppError`; no forwarding `try/catch`
- [ ] State changes go through the `transport-event` skill
- [ ] Cross-tenant access manually confirmed to 404
