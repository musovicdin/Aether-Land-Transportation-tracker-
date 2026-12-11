---
name: db-migration
description: Use when changing the Postgres schema — adding a table or column,
  changing a type, adding an index or constraint, or rolling one back. Covers
  generating the migration, tenant-scoping new tables with company_id, writing a
  reversible up/down, and keeping the Sequelize model in sync. Triggers on
  "add a column", "new table", "migration", "change the schema".
---

# Database migration

Never change the schema by editing a model and calling `sequelize.sync()` — that
silently diverges from production. Schema changes always go through a migration.

## The tables, in build order

Per PRD §13 — don't create a table before the one it references:

`companies` → `users` → `company_memberships` → `locations` → `vehicles` →
`drivers` → `transports` → `transport_stops` → `transport_events` →
`loading_records` / `unloading_records` → `attachments` (optional)

`company_memberships` is what joins a user to a company **with a role** —
authorization reads it, so users do not carry a `company_id` directly.

## Non-negotiable for a new table

Every tenant-scoped table gets:

- `id UUID PRIMARY KEY` — not auto-increment integers. Sequential ids across
  tenants are guessable and make a cross-tenant bug trivially exploitable.
- `company_id UUID NOT NULL` with an FK to `companies` and an index.
- Any unique constraint **includes `company_id`** — a plate number is unique
  *per company*, not globally.
- `created_at` / `updated_at TIMESTAMPTZ NOT NULL`.

`companies` itself and other global tables are the only exception. If you think a
new table doesn't need `company_id`, say why out loud before leaving it off.

## Steps

1. **Check state first.**
   ```bash
   npm run migrate:status --workspace backend
   ```
   Someone else's pending migrations must be applied before you add yours.

2. **Generate the file.**
   ```bash
   npm run migration:new --workspace backend -- add-transports-table
   ```
   This writes `backend/migrations/<timestamp>-add-transports-table.js`. Keep the
   generated timestamp — it's the ordering key.

3. **Write `up` and `down`.** Plain CommonJS (`module.exports`, not `export`), the
   `queryInterface` API, and column names in **snake_case** (models use
   `underscored: true`, so `companyId` in code is `company_id` here):

   ```js
   'use strict';

   module.exports = {
     async up(queryInterface, Sequelize) {
       await queryInterface.createTable('transports', {
         id: {
           type: Sequelize.UUID,
           defaultValue: Sequelize.literal('gen_random_uuid()'),
           primaryKey: true,
         },
         company_id: {
           type: Sequelize.UUID,
           allowNull: false,
           references: { model: 'companies', key: 'id' },
           onDelete: 'CASCADE',
         },
         // Human-readable id shown in the UI. Unique PER COMPANY, not globally.
         reference: { type: Sequelize.STRING, allowNull: false },
         external_reference: { type: Sequelize.STRING, allowNull: true },
         status: { type: Sequelize.STRING, allowNull: false, defaultValue: 'draft' },
         priority: { type: Sequelize.STRING, allowNull: false, defaultValue: 'normal' },
         // Delay/exception are FLAGS, never statuses — a transport is
         // in_transit AND delayed at the same time.
         is_delayed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
         delay_reason: { type: Sequelize.TEXT, allowNull: true },
         vehicle_id: { type: Sequelize.UUID, allowNull: true,
           references: { model: 'vehicles', key: 'id' }, onDelete: 'RESTRICT' },
         driver_id: { type: Sequelize.UUID, allowNull: true,
           references: { model: 'drivers', key: 'id' }, onDelete: 'RESTRICT' },
         // Planned and actual are ALWAYS separate columns (PRD 4.1.D).
         planned_departure_at: { type: Sequelize.DATE, allowNull: true },
         expected_arrival_at: { type: Sequelize.DATE, allowNull: true },
         actual_departure_at: { type: Sequelize.DATE, allowNull: true },
         actual_arrival_at: { type: Sequelize.DATE, allowNull: true },
         created_at: { type: Sequelize.DATE, allowNull: false },
         updated_at: { type: Sequelize.DATE, allowNull: false },
       });

       // The reference is unique within a company, never across the platform.
       await queryInterface.addConstraint('transports', {
         fields: ['company_id', 'reference'],
         type: 'unique',
         name: 'transports_company_id_reference_unique',
       });

       // Every tenant query filters on company_id, so index it — together with
       // the columns the module's main screens sort and filter by.
       await queryInterface.addIndex('transports', ['company_id']);
       await queryInterface.addIndex('transports', ['company_id', 'status']);
       await queryInterface.addIndex('transports', ['company_id', 'planned_departure_at']);
     },

     async down(queryInterface) {
       await queryInterface.dropTable('transports');
     },
   };
   ```

   The `transport_events` table is the one to get right first — it is append-only
   and future GPS events reuse it unchanged:

   ```js
   await queryInterface.createTable('transport_events', {
     id: { type: Sequelize.UUID, defaultValue: Sequelize.literal('gen_random_uuid()'), primaryKey: true },
     company_id: { type: Sequelize.UUID, allowNull: false,
       references: { model: 'companies', key: 'id' }, onDelete: 'CASCADE' },
     transport_id: { type: Sequelize.UUID, allowNull: false,
       references: { model: 'transports', key: 'id' }, onDelete: 'CASCADE' },
     event_type: { type: Sequelize.STRING, allowNull: false },
     source: { type: Sequelize.STRING, allowNull: false, defaultValue: 'manual' }, // 'gps' later
     user_id: { type: Sequelize.UUID, allowNull: true,          // null only for gps events
       references: { model: 'users', key: 'id' }, onDelete: 'SET NULL' },
     location_id: { type: Sequelize.UUID, allowNull: true,
       references: { model: 'locations', key: 'id' }, onDelete: 'SET NULL' },
     latitude: { type: Sequelize.DECIMAL(9, 6), allowNull: true },   // for gps
     longitude: { type: Sequelize.DECIMAL(9, 6), allowNull: true },
     metadata: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
     notes: { type: Sequelize.TEXT, allowNull: true },
     occurred_at: { type: Sequelize.DATE, allowNull: false },   // when it happened
     created_at: { type: Sequelize.DATE, allowNull: false },    // when it was recorded
     updated_at: { type: Sequelize.DATE, allowNull: false },
   });

   await queryInterface.addIndex('transport_events', ['company_id', 'transport_id', 'occurred_at']);
   ```

   `occurred_at` and `created_at` are both needed: recording yesterday's arrival
   today must stay truthful. `user_id` is `SET NULL` rather than `CASCADE` — a
   deleted user must not erase history (PRD 9.12).

   `gen_random_uuid()` is built into Postgres 13+ — no extension needed.

4. **Apply it, then prove the rollback works.**
   ```bash
   npm run migrate --workspace backend
   npm run migrate:undo --workspace backend
   npm run migrate --workspace backend
   ```
   A `down` that throws or no-ops is a broken migration, even if `up` succeeded.

5. **Update the model** in `backend/src/models/` and register it in `initModels()`
   in `src/db/index.ts`, declaring associations there once every model exists.
   The migration is the truth; the model must match it on nullability, defaults,
   and types.

   Every tenant model belongs to `Company`, and `companyId` is part of its
   attributes so services can filter on it.

6. **Verify.**
   ```bash
   npm run typecheck --workspace backend
   npm run db:psql        # then: \d transports
   ```

## Deciding column types

| Kind of data | Use | Not |
| --- | --- | --- |
| Identifier | `UUID` | `INTEGER` autoincrement |
| Timestamp | `DATE` (→ `TIMESTAMPTZ`) | `STRING` |
| Money, weight, volume | `DECIMAL(12, 3)` | `FLOAT` / `DOUBLE` |
| Status / type | `STRING` + a TS union in the model | a Postgres `ENUM` |
| Ordering (stop sequence) | `INTEGER NOT NULL` | a float "position" |

Avoid Postgres `ENUM` types: adding a value needs its own migration and they are
painful to reorder. A `STRING` column plus a TypeScript union gives the same
safety where it matters, at no migration cost.

## Gotchas

- Adding a `NOT NULL` column to a populated table needs a `defaultValue`, or a
  three-step migration: add nullable → backfill → set not-null.
- `queryInterface.changeColumn` does not reliably reverse itself; write the
  explicit inverse in `down`.
- Wrap multi-statement migrations in a transaction so a mid-way failure rolls back:
  `await queryInterface.sequelize.transaction(async (t) => { … })` — and pass
  `{ transaction: t }` to every call inside.
- Foreign keys need a deliberate `onDelete`. `CASCADE` for records owned by the
  company; `RESTRICT` for references that must not silently vanish (a vehicle with
  transport history).
- **`transport_events`, `loading_records`, and `unloading_records` are history.**
  No migration may delete rows from them, and no model may expose a destroy on
  them (PRD §9.6, §9.12). A data-fixing migration appends a correcting row; it
  does not rewrite the past.
- **Planned and actual timestamps are always separate columns.** Never reuse
  `planned_departure_at` to store the actual one.
- **Statuses are `STRING` + a TS union**, so adding `ready_for_dispatch` later
  needs no migration. Same for `priority`, `stop_type`, and `source`.
- `transport_stops` needs `sequence INTEGER NOT NULL` and a unique constraint on
  `(transport_id, sequence)` — ordering is part of the domain, not a display detail.
- `npm run db:reset` destroys all local data. **Ask before running it.**
- `migrations/package.json` and `seeders/package.json` contain only
  `{"type":"commonjs"}`. They exist because the backend is an ES module and
  sequelize-cli generates CommonJS. Deleting one makes every migration in that
  folder fail with `ERR_REQUIRE_ESM`.
