---
name: tenant-isolation-audit
description: Use to audit the backend for multi-tenant data leaks — before merging
  anything that touches queries, auth, roles, reports, exports, or a tenant-scoped
  model, or when asked whether company data is properly isolated. Finds queries
  missing companyId, client-supplied tenant ids, unscoped findByPk, unscoped
  aggregates and exports, missing role checks, rewritten event history, and unique
  constraints without company_id. Triggers on "check tenant isolation", "is this
  leaking data", "audit companyId", "multi-tenant review".
---

# Tenant isolation audit

A cross-tenant leak is the worst defect this app can ship: one company reading
another's transports, drivers, or customers. This audit is mechanical — run every
check and report findings with `file:line`, not a general impression.

## 1. Queries missing a tenant scope

```bash
rg -n 'findByPk' backend/src --glob '!*.test.ts'
rg -n '\.(findOne|findAll|findAndCountAll|count|update|destroy)\(' backend/src -A 4
```

For each hit on a tenant-scoped model, confirm `companyId` is in the `where`.

- `findByPk` on a tenant model is **always** a finding — it cannot be scoped.
- `where: { id }` with no `companyId` is a finding.
- A fetch followed by `if (row.companyId !== companyId)` is a finding: it leaks
  existence through timing and response differences, and it's one forgotten check
  from a breach. Scope the `WHERE` instead.
- `Model.update(...)` / `destroy(...)` without `companyId` in the `where` is a
  finding — it can modify another tenant's rows.

## 1b. Aggregates, reports, and exports

Dashboard counts and report queries leak just as easily as a `SELECT` (PRD
§9.13–14), and raw SQL bypasses model scoping entirely:

```bash
rg -n '(count|sum|avg|min|max|fn\(|literal\(|QueryTypes|sequelize\.query)' backend/src
rg -n 'export|download|attachment|report' backend/src/services backend/src/controllers
```

Every aggregate needs `company_id` in its `WHERE`. Every export and attachment
download must authorize the tenant before streaming a byte. A `COUNT(*)` with no
`company_id` is the same bug as an unscoped list.

## 2. Tenant id coming from the client

```bash
rg -n 'companyId' backend/src/routes backend/src/controllers
rg -n '(body|query|params)\.(companyId|company_id)' backend/src
```

`companyId` must come from `authOf(req)` (which reads `req.auth`) and nowhere
else. Any read from
`req.body`, `req.query`, or `req.params` is a critical finding. It must also not
appear in a zod request schema — accepting it at all is the bug.

## 3. Services not taking `companyId` first

```bash
rg -n '^export (async )?function' backend/src/services
```

Every exported service function touching tenant data takes `companyId` as its
first parameter. A function that derives it internally, defaults it, or accepts it
as optional is a finding.

## 4. Unverified foreign references

When a payload supplies another record's id — `vehicleId`, `driverId`,
`locationId` — the service must confirm that record belongs to the
same company before using it:

```ts
const vehicle = await Vehicle.findOne({ where: { id: vehicleId, companyId } });
if (!vehicle) throw new AppError(404, 'Vehicle not found');
```

Assigning a foreign id straight onto a row without this check is a finding: it
lets company A attach company B's vehicle to its transport.

## 5. Nested resources

A stop belongs to a transport belongs to a company. Loading a stop by id must
still constrain on `companyId`, either directly or through the include:

```ts
await TransportStop.findOne({
  where: { id: stopId },
  include: [{ model: Transport, as: 'transport', where: { companyId }, required: true }],
});
```

`required: true` matters — without it the join is a `LEFT JOIN` and the `where`
does not filter.

## 6. Schema-level checks

```bash
rg -n 'addIndex|addConstraint|unique' backend/migrations
rg -n 'company_id' backend/migrations
```

- Every tenant table has `company_id UUID NOT NULL` with an FK and an index.
- Every unique constraint on a tenant table **includes `company_id`**. A globally
  unique plate number or order reference leaks the existence of other companies'
  records and breaks legitimate collisions between tenants.
- Tenant tables use `UUID` primary keys, not sequential integers.

Confirm against the live database, not just the migration files:

```bash
npm run db:psql
# \d transports        -- check company_id, its FK, and the indexes
```

## 7. Route protection and roles

```bash
rg -n 'router\.(get|post|put|patch|delete)' backend/src/routes -B 6
rg -n 'requireRole|req\.auth\.role' backend/src
```

- Every tenant-scoped router applies `requireAuth` — `router.use(requireAuth)` at
  the top, or per route. An unprotected route under `/api` is a finding unless
  deliberately public (login, health).
- `requireAuth` must resolve the company from **`CompanyMembership`**, not from a
  `companyId` claim the client could influence.
- **Mutating routes need a role check**, not just authentication (PRD §9.2). A
  Viewer reaching a create/update/delete handler is a finding.
- **Platform-admin routes must not share the tenant authorization path.** A
  `platform_admin` value inside the company role enum is a finding — it lets one
  check accidentally grant cross-tenant access.

## 7b. History integrity

```bash
rg -n 'TransportEvent\.(update|destroy)|LoadingRecord\.destroy|UnloadingRecord\.destroy' backend/src
```

Any `update` or `destroy` on an event or loading/unloading record is a finding:
history is append-only, and corrections must be new, visible events (PRD §9.12).

## 8. Prove it at runtime

Static checks miss logic bugs. For any endpoint touched:

1. Sign in as company A.
2. Request a company-B record by id.
3. Confirm **404** — not 403, not 200, not an empty 200.

A 403 is itself a minor finding: it confirms the record exists.

## Report

List each finding as `file:line`, what is wrong, and the concrete leak it enables.
Rank critical (cross-tenant read or write possible) above advisory (works, but
fragile). If everything passes, say so in one line and name which checks you ran —
do not pad it.
