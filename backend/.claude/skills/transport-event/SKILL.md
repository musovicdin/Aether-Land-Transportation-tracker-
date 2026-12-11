---
name: transport-event
description: Use when anything changes a transport's or stop's state — status
  transitions, assigning/unassigning a vehicle or driver, loading/unloading
  start/complete, arrival, departure, reporting or clearing a delay or exception,
  completion, cancellation, or correcting a past record. Covers the append-only
  event write, the status projection, transition validation, and actor/source.
  Triggers on "change status", "mark as departed", "record arrival", "confirm
  loading", "report a delay", "cancel a transport", "assign a driver".
---

# Record a transport event

The event timeline is this application's core architecture (PRD §5.3). Current
status is a **projection** for fast queries; the **event stream is the truth**.
Getting this wrong loses the audit trail and breaks the GPS seam.

## The invariant

**A state change and its event are written together, in one transaction, or not
at all.** A status change with no event is a bug. An event with no state change is
fine (a reported delay, a note) — the reverse never is.

## Steps

### 1. Validate the transition

Status changes go through the single lifecycle module — never an inline `if`:

```ts
import { assertTransition } from './transportLifecycle.js';

assertTransition(transport.status, next); // throws AppError(409) if not allowed
```

The transition table lives in `backend/CLAUDE.md`. If you need a transition it
doesn't allow, change the table — don't bypass it locally.

Extra guards that are not expressible as a transition:

- `completed` requires **every required stop completed** and final delivery
  satisfied. Otherwise `409`.
- `cancelled` is reachable from any non-terminal status, and is terminal.
- `completed` and `cancelled` accept no further transitions.

### 2. Check the role

Authorization is per action, not just per route. A Viewer cannot record
operational updates; a Dispatcher can. Enforce with `requireRole` on the route or
an explicit check in the service — and **never** rely on the UI having hidden the
button.

### 3. Write both, in one transaction

```ts
export async function recordDeparture(
  companyId: string,
  transportId: string,
  actorId: string,
  { occurredAt }: { occurredAt: Date },
) {
  return sequelize.transaction(async (tx) => {
    const transport = await Transport.findOne({
      where: { id: transportId, companyId },
      transaction: tx,
      lock: tx.LOCK.UPDATE,            // two dispatchers can click at once
    });
    if (!transport) throw new AppError(404, 'Transport not found');

    assertTransition(transport.status, 'in_transit');

    const previous = transport.status;

    await transport.update(
      { status: 'in_transit', actualDepartureAt: occurredAt },
      { transaction: tx },
    );

    await TransportEvent.create(
      {
        companyId,
        transportId,
        eventType: 'departed',
        source: 'manual',
        userId: actorId,
        occurredAt,
        metadata: { fromStatus: previous, toStatus: 'in_transit' },
      },
      { transaction: tx },
    );

    return transport;
  });
}
```

Note the `lock: tx.LOCK.UPDATE`. Status changes are a read-then-write on a row two
users may touch simultaneously; without the row lock, two concurrent departures
can both pass `assertTransition`.

### 4. Fill every event field that applies

| Field | Rule |
| --- | --- |
| `companyId` | Always. Events are tenant data too. |
| `transportId` | Always. |
| `eventType` | From the PRD's list — the list in `models/transportEvent.ts`, which is the only definition. Note the names the PRD's prose does not match exactly: arrival at a stop is `stop_arrived`, a GPS position is `position_reported`, completion is `status_changed` with `toStatus: 'completed'`, and cancellation is `cancelled`. Don't invent a synonym for one that exists. |
| `source` | `'manual'` now. `'gps'` is Phase 2 and uses this same table. Never omit it. |
| `userId` | **Required for every manual action** (PRD §9.11). Never null for a manual event. |
| `occurredAt` | When it *happened*, which may differ from when it was recorded. |
| `locationId` | When the event happens at a stop/location. |
| `metadata` | Structured detail — `fromStatus`/`toStatus`, assigned ids, delay minutes, and any free-text note under a `note` key. **There is no `notes` column**: a dedicated one would have changed the anchored event payload for a single text field, so free text goes in `metadata` where it is already hashed and already rendered. |

Keep `occurredAt` and the row's `createdAt` separate — a user recording yesterday's
arrival today needs both to stay truthful.

### 5. Delay and exception are flags

Never a status. `delay_reported` sets the condition fields; `delay_cleared` clears
them. The transport's lifecycle status is untouched — it stays `in_transit` *and*
delayed.

```ts
await transport.update({ isDelayed: true, delayReason: reason }, { transaction: tx });
await TransportEvent.create({ …, eventType: 'delay_reported', metadata: { reason, minutes } }, { transaction: tx });
```

### 6. Corrections are new events, never edits

**Never `UPDATE` or `DELETE` a `TransportEvent`** to fix history (PRD §9.12). To
correct a mistake, append an event that states the correction, with the original
referenced in `metadata`. The wrong entry stays visible — that is the point of an
audit trail.

If you are about to write `TransportEvent.update(...)` or `.destroy(...)`, stop.

### 7. Loading and unloading records

A `LoadingRecord` / `UnloadingRecord` is the operational detail; the event is the
timeline entry. Write **both** — the record with its timestamps, responsible user,
optional quantity, confirmation and discrepancy notes, and the matching
`loading_started` / `loading_completed` event, in the same transaction.

### 8. Verify

```bash
npm run typecheck --workspace backend
```

Then exercise it:

1. Drive one transport through the full happy path — `draft` → `planned` →
   `ready_for_dispatch` → `loading` → `dispatched` → `in_transit` → `arrived` →
   `unloading` → `completed` — and confirm the event count and order match the
   actions taken.
2. Attempt an **illegal transition** (e.g. `draft` → `completed`) and confirm `409`.
3. Attempt `completed` with a pending stop and confirm `409`.
4. Attempt the change as **another company's** user and confirm `404`.

## Checklist

- [ ] Transition validated through the single lifecycle module
- [ ] Role checked for the action, not just the route
- [ ] Row locked (`LOCK.UPDATE`) before a read-then-write on status
- [ ] State change and event in **one transaction**
- [ ] `source` set; `userId` set for every manual action
- [ ] `occurredAt` distinct from `createdAt`
- [ ] Delay/exception written as flags, not statuses
- [ ] No `UPDATE`/`DELETE` on any existing event
- [ ] `companyId` on the event and in every `WHERE`
- [ ] Illegal transition and cross-tenant attempt both manually confirmed
