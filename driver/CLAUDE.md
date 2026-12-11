# Driver app

Vite 8 · React 19 · TypeScript · Tailwind v4. Dev server on **:5174**.
**Mobile only.** There is no desktop layout and none is wanted.

Read the root `CLAUDE.md` first, then `backend/CLAUDE.md` for the API this app
talks to (`/api/driver/*`). `docs/PRD.md` is authoritative.

## What this app is

One screen. A driver opens it to answer one question — *what do I do next?* —
and every tap is an answer to that question. Sign in, see today's run, confirm
each step, report a problem. That is the entire product.

There are exactly **two routes**: `/login` and `/`. An invitation-based
registration screen existed briefly and was removed on 2026-12-08 — accounts
are seeded, so the app never creates one.

Equally important: **what it is not.** It is not the office app with buttons
hidden. It is a separate authorization surface that can reach four endpoints
and nothing else. If a feature here needs data the driver API does not already
return, the question to ask first is whether a driver should see it at all.

## Why it is a workspace and not a separate repo

The session cookie, the types, and the test/lint/build commands are all
shared. `npm run dev` brings up Postgres, the API, the office app and this one
together, which is what makes the full loop — dispatcher assigns → driver
confirms → dispatcher sees it on the live map — testable at all.

Extracting it later (React Native, Capacitor) stays cheap because the boundary
that matters is the HTTP API, and that already exists.

## The rules that are not style preferences

- **No business rules live here.** Which statuses a driver may set comes from
  `transport.allowedStatuses`; which stop actions are offered comes from
  `stop.allowedStatuses`. Both are computed server-side. **Never add a
  transition map to this app** — the office app does not have one either, for
  the same reason: a second copy drifts and starts offering moves the API
  refuses.
- **Every interactive element clears 44px** (`min-h-touch`). WCAG 2.5.5 and
  Apple's HIG floor, and the person tapping is one-handed in a cab. A control
  below it is a bug, not a tight layout.
- **Times are shown in the COMPANY's time zone, never the phone's.** A driver
  crossing a border changes their device's zone mid-journey; a planned 08:00
  that silently becomes 07:00 is a missed slot. `lib/datetime.ts` takes the
  zone from the session, and the screen says which zone it is using.
- **DECIMAL values stay strings.** Cargo weight and quantity are rendered as
  received. Parsing to a float is exactly what the column type prevents.
- **Status is never colour alone.** Every badge carries its label; delay and
  exception are separate indicators beside the status, never folded into it —
  a transport is `in_transit` *and* delayed at once.
- **Planned and actual are distinct and labelled.** "Planned 08:00" and "Left
  08:15" are different facts and a driver must never read one as the other.

## Auth

- Email + a **6-digit PIN** against `POST /api/auth/login/pin`. Accounts are
  created by a backend **seeder** (`seeders/*-demo-driver-logins.js`) — there
  is no registration screen here and no endpoint that mints a credential. If a
  driver forgets their PIN, it is reset in the seeder/database, not through
  the app.
- The session is an **httpOnly cookie**. JavaScript cannot read it, so auth
  state comes from `GET /api/auth/me` on load. **Nothing is ever written to
  `localStorage` except the remembered email** — a phone is the device most
  likely to be lost.
- A 401 anywhere clears the session **once**, centrally, in `AuthProvider` via
  `lib/sessionEvents.ts`. Never handle a 401 in a component.

## Data

`hooks/useWork.ts` is the whole data layer. It polls `GET /api/driver/work`
every 20 seconds — slower than the office tracking screen's 5s, because this
is mobile data and the thing that changes is a dispatcher reassigning work,
which happens on a human timescale.

**Mutations SET the cache from their response; they do not invalidate.** Every
driver endpoint returns the complete work view precisely so one round trip
settles everything a change cascades into. Invalidating would spend a second
request to learn what the first already said.

## Styling

Token **names and values are copied from the office app** so the two read as
one product. Use semantic tokens (`bg-surface`, `text-fg`, `border-border`) —
a raw palette colour will not invert.

**Dark mode follows the phone** via `prefers-color-scheme`, with no toggle:
one less control on a screen that should only answer one question. The
`@custom-variant dark` declaration and the token block must stay on the *same*
switch — keying `dark:` utilities off a class while the tokens use a media
query half-applies the theme and reads as a styling bug.

`brand-600` is the action colour, never `brand-500` (3.24:1 on white fails AA).

## Files

| Area | Files |
| --- | --- |
| Entry | `main.tsx`, `App.tsx`, `index.css` |
| Data | `api.ts`, `hooks/useWork.ts`, `types.ts` |
| Auth | `providers/AuthProvider.tsx` + `authContext.ts`, `hooks/useAuth.ts`, `lib/sessionEvents.ts` |
| Pages | `pages/login-page.tsx`, `pages/work-page.tsx` |
| Components | `Button` `Card` `Banner` `StatusBadge` `PinInput` `StopList` `TransportCard` `ReasonSheet` |
| Helpers | `lib/cn.ts`, `lib/datetime.ts`, `lib/humanise.ts`, `lib/queryClient.ts` |

`PinInput` is deliberately **one input, not six boxes**: six boxes are
announced as six unrelated fields by a screen reader, cannot be filled by a
password manager, and need a custom backspace dance that breaks differently on
every phone.

## Testing it locally

```bash
npm run dev          # from the repo root: db + api + office + driver
```

Driver logins come from `backend/seeders/20261208103000-demo-driver-logins.js`.
To add one, add a row there and re-run `npm run seed -w backend`; the seeder
skips drivers that already have an account, so it is safe to re-run.

Seeded logins (development only — these PINs are in a git repository):

| Email | PIN | Company |
| --- | --- | --- |
| `jasmin.delic@northwind.test` | `246810` | Northwind |
| `davor.kovac@northwind.test` | `246810` | Northwind |
| `lukas.gruber@meridian.test` | `135791` | Meridian |

Sign in as Jasmin and Davor to see the colleague-isolation axis; Lukas is the
cross-tenant check.

**Cookies are not port-scoped.** `localhost:5174` and `localhost:5173` share
one cookie jar, so signing into the driver app signs you out of the office app
and vice versa. Use two browser profiles (or one normal and one private
window) to have both open at once. In production the two apps are different
hostnames and the problem does not arise.

## Commands

```bash
npm run dev        # vite on :5174
npm run build      # tsc -b && vite build
npm run typecheck  # tsc -b
npm run lint       # oxlint (not ESLint)
```
