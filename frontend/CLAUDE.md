# Frontend

Vite 8 · React 19 · TypeScript · Tailwind CSS v4. Dev server on **:5173**.

Read the root `CLAUDE.md` first — product scope, domain model, lifecycle, roles,
and the shared API contract live there. `docs/PRD.md` is authoritative. Use the
domain model's names in components and props.

## Navigation

The app's shape is fixed by the PRD. Build screens into this tree:

```
Dashboard
Transportation & Shipments
├── All Transports          list: search, filter, sort, paginate
├── Create Transport        form: general, route & stops, resources, schedule, cargo
├── Vehicles
├── Drivers
└── Locations
Tracking & Reports
├── Transport Tracking      search one transport, see status + stop progress
└── Reports                 7 MVP reports, date range + vehicle/driver/status filters
                            (Transport History is the first of the seven, not a
                            separate screen that would duplicate it)
Settings
├── Company Profile
├── Users & Permissions
└── General Settings
```

**Navigation and actions are permission-aware** — a Viewer should not see a
"Create Transport" button. But hiding is **convenience only**: authorization lives
in the backend, and the UI must never be the only check.

## Naming

File naming depends on **what the file is**:

| Kind | File | Export | Example |
| --- | --- | --- | --- |
| Component | **`PascalCase.tsx`** | same name | `TransportCard.tsx` → `TransportCard` |
| Page / screen | **`kebab-case.tsx`** | `PascalCase` | `transport-list-page.tsx` → `TransportListPage` |
| Hook | `useSomething.ts` | same name | `useTransportList.ts` → `useTransportList` |
| Everything else | `camelCase.ts` | — | `queryClient.ts`, `sessionEvents.ts`, `authContext.ts`, `formatDate.ts` |
| Folder | `kebab-case` | — | `components/`, `pages/`, `transport-stops/` |

- **A component file's name matches its export exactly** — `AppShell.tsx` exports
  `AppShell`. One component per file.
- **Pages are the deliberate exception**: the file is `kebab-case`, the export
  stays `PascalCase` (`login-page.tsx` → `LoginPage`). Page files map to URL
  segments, so kebab-case reads closer to the route.
- **The component function is always `PascalCase`**, whatever the filename. Not a
  style choice: JSX treats a lowercase tag as an HTML element, so
  `<transportCard />` renders an unknown element instead of the component.
- A **provider is a component**, so it is `PascalCase.tsx` (`AuthProvider.tsx`).
  The context module beside it is not a component, so it stays `camelCase.ts`
  (`authContext.ts`).
- Props types are `Props` locally, or `TransportCardProps` when exported.
- **Case-only renames need two steps**: `mv a.tsx .tmp && mv .tmp A.tsx`. macOS
  filesystems are case-insensitive, so a direct `mv A.tsx` is a no-op.
- For the same reason the **dev server will happily serve a wrong-case import**
  (`./components/appShell` resolves to `AppShell.tsx` locally) while a
  case-sensitive Linux CI or production build fails. `npm run typecheck` catches
  it as `TS1261`, so run it before pushing — the browser working is not proof.

## State: Context vs. prop drilling

- **Fewer than ~3 props to pass down → drill them.** Explicit props are easier to
  read and move. Don't create a provider to avoid two arguments.
- **Context when it's genuinely shared** — the signed-in user, their company and
  role, theme, toasts, or a filter set several sibling panels read. Also reach for
  it once drilling crosses three-plus levels or the prop list keeps growing.
- One context per concern, each with its own `useX()` hook that throws outside its
  provider:
  ```ts
  export function useAuth() {
    const ctx = useContext(AuthContext)
    if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
    return ctx
  }
  ```
  Never export the raw context — components use the hook.
- **Context is not a cache.** Server data belongs with the component that needs it
  (via a fetching hook), not parked in a global provider.

Use your judgment; these are defaults, not laws. If a case is borderline, pick the
simpler one and say why in a comment.

## Reusable components

Prefer reuse — this app is lists, tables, filters, forms, status badges, and detail
panels repeated across three modules, and that repetition should live in one place.

- Build primitives in `src/components/` (`Button.tsx`, `DataTable.tsx`,
  `Modal.tsx`, `StatusBadge.tsx`, `EmptyState.tsx`, `FilterBar.tsx`,
  `DateRangePicker.tsx`, `Timeline.tsx`) and compose screens from them.
- Check for an existing primitive before writing UI. Extend it rather than forking
  a near-duplicate.
- **Extract on the second real use, not the first imagined one.** A component with
  eight boolean props has usually been over-generalized — split it instead.
- Keep primitives presentational. Data fetching and business rules live in hooks
  and screens, not inside a `<DataTable>`.

## Custom hooks

Extract when logic is reused, or when hook soup obscures what a component renders.
Likely here: `useTransportList`, `useTransportFilters`, `usePagination`,
`useDebouncedValue`, `useDisclosure`, `usePermissions`.

A hook owns one concern and returns a named object past two values:
`{ transports, isLoading, error, refetch }`.

## Data fetching

- **`src/api.ts` is the only place that calls `fetch`.** Components and hooks call
  `api<T>()` for single records, or **`apiList<T>()`** for paginated endpoints,
  which keeps the `{ data, meta }` envelope instead of unwrapping `data`. Both
  share one `request()`, which is what keeps cookie credentials and central 401
  handling in one place — a hook calling `fetch` itself silently skips both.
- Use **relative** paths (`/api/transports`). `vite.config.ts` proxies `/api/*` and
  `/health` to the backend in dev, so no CORS and no hardcoded port.
- Responses follow the contract: `{ data }` on success, `{ error }` on failure.
  `api<T>()` unwraps `data` and throws `ApiError` (carrying `status`) otherwise.
- **List screens paginate from the start.** A company's transport history will not
  stay small — read `meta` and never fetch-all-then-filter.
- **The list screen pattern** is `pages/locations-page.tsx`: `Toolbar` (debounced
  search + `FilterSelect`s) → `DataTable` → `Pagination`, all inside one
  `Card padded={false}`, with the full query object as the React Query key so
  paging back is instant. Copy it for every list screen.
- **Debounce search** with `useDebouncedValue` — every keystroke would otherwise
  be a tenant-scoped database query.
- **Reset to page 1 in the change handler**, not in an effect watching the
  debounced value: React's `set-state-in-effect` rule flags the latter, and the
  effect version can leave you on a page the narrowed results no longer have.
- **Capacities and other DECIMAL values stay strings** through the form and onto
  the wire. `formatCapacity()` trims a DECIMAL's trailing zeros with string ops,
  deliberately not `Number()` — parsing to a float is exactly what the column
  type exists to prevent.
- **Operational state gets its own control and endpoint**, separate from the
  edit form: vehicle status is a row-level select hitting
  `PATCH /:id/status`, and it is *disabled* when the value is `assigned` rather
  than left to fail with a 409.
- Search, filter, and sort belong in the **query string sent to the backend**, not
  in a client-side `.filter()` over a partial page.

## Displaying domain data

- **Status is one of ten values** (`draft` … `cancelled`). Render it through the
  shared `StatusBadge` primitive so a colour or label changes in one place.
- **Delay and exception are separate indicators, not statuses.** A transport can be
  `in_transit` *and* delayed — show both. Never collapse "delayed" into the status
  badge.
- **Never convey status by colour alone** — always pair it with text.
- **Planned and actual times are distinct fields.** Label them as such; never show
  `actualDepartureAt` in a column headed "Departure" where a user could read it as
  the plan. Show both where it matters.
- **Timestamps arrive as UTC ISO-8601 strings and are displayed in the
  company/user timezone.** Convert at the edge, in one formatting helper — not
  inline per component, and never store a formatted string.
- Stop sequence is **ordered and meaningful**: render stops in `sequence` order and
  show progress as completed/remaining.
- The **event timeline** is append-only history — render it newest-or-oldest-first
  consistently, and show each event's actor and whether its source was manual or GPS.

## Auth — tokens live in cookies

- The token is in an **httpOnly cookie** set by the backend. **JavaScript cannot
  read it, and that's the point** — never try, and never copy a token into
  `localStorage`, `sessionStorage`, or a `VITE_*` var.
- Because the cookie is invisible to the app, **auth state comes from the server**:
  call `/api/auth/me` on load and keep the result (user, company, role) in an
  `AuthProvider`. "Do I have a cookie?" is not a question the frontend can answer.
- `api()` sets `credentials: 'include'`. Leave it — without it the browser silently
  omits the cookie and everything 401s.
- Logging out means asking the backend to clear the cookie, not deleting local state.
- A `401` means the session is gone: clear auth state and redirect to login. Handle
  this **once, centrally** — not per component.
- Role checks in React are convenience only. Authorization and `companyId` scoping
  are enforced in the backend; the frontend must never be the only check.

## Memoization

Correctness first, then measure. React 19 is fast and premature memoization adds
noise and bugs.

- **`useMemo`** for genuinely expensive derived work — grouping a long event
  timeline, aggregating dashboard KPIs. Not for `a + b` or a small `.map()`.
- **`useCallback`** when the function is another hook's dependency or goes to a
  `React.memo` child. On a plain `<button onClick>` it does nothing.
- **Get the dependency array right.** A wrong array is a stale-data bug, which
  costs more than the render you saved.
- `React.memo` only helps when props are stable; memoizing a component handed a
  fresh object literal every render is pure overhead.

## Styling — the design system

Full catalogue in `docs/design-system.md`. The binding rules:

**Use semantic tokens, never raw palette colours.** `src/index.css` defines two
layers: a fixed palette (`brand-*`, `gray-*`, `success-*`, …) and *semantic*
tokens that are redefined under `.dark`.

| Use | Not |
| --- | --- |
| `bg-surface`, `bg-canvas`, `bg-surface-subtle` | `bg-white`, `bg-gray-50` |
| `text-fg`, `text-fg-muted`, `text-fg-heading` | `text-gray-700`, `text-slate-500` |
| `border-border`, `border-border-strong` | `border-gray-200` |

A raw palette colour in a component is a bug: it will not invert in dark mode.
The exception is a deliberate `dark:` pair inside a status map (see `Badge.tsx`).

**`brand-600` is the action colour, not `brand-500`.** White on `brand-500` is
4.14:1 and fails WCAG AA; `brand-600` is 5.18:1. Do not "brighten" buttons.

**The sidebar is dark ink in both themes.** Inside it use the `sidebar-*`
tokens only — the page's `fg-*` tokens are dark text and vanish there.

**Compose from the primitives** in `src/components/` — `Button` `Card`
`CardHeader` `Badge` `DataTable` `Modal` `Tabs` `TextField` `SelectField`
`EmptyState` `Skeleton` `Avatar` `PageHeader`. Extend one rather than forking a
near-duplicate, and use `cn()` from `src/lib/cn.ts` to merge classes so a
`className` override actually wins.

**Shape vocabulary:** `rounded-2xl` cards, `rounded-xl` inner tiles,
`rounded-lg` controls, `rounded-full` pills. Card padding `p-5 md:p-6`; grid gaps
`gap-5` for cards, `gap-4` for dense rows.

**No new CSS files, no `tailwind.config.js`** (Tailwind v4 is configured in CSS).
If a utility string is unreadable, the markup should be a component.

**Dates** go through `src/lib/datetime.ts` and are formatted in the **company's**
time zone — never `new Date().toLocaleString()` inline.

Visual reference: `github.com/danilo62x/fleet-react` (MIT) informed the layout and
component vocabulary. **Inspiration only — do not copy its code**, and we
deliberately diverge on brand colour, token architecture and accessibility.

## Accessibility floor

Real `<button>`/`<a>` over clickable `<div>`s; every input has a label; every image
has `alt`; tables use proper `<th>` with scope; status never by colour alone.

## Lifecycle actions come from the backend

`transport.allowedTransitions` is computed server-side from the transition table.
`StatusActions` renders exactly those buttons. **Do not add a transition map to
the frontend** — the lifecycle has one definition, and a second copy would drift
and start offering moves the API refuses.

## Disabled control vs. server 409 — where the line is

In `AssignmentPanel`, a vehicle in maintenance and a driver with an expired
licence are **disabled options**: wrong regardless of context, so the UI says so.
A vehicle already `assigned` elsewhere is **not** disabled — it may be perfectly
free for this transport's window, and only the backend knows. That one comes back
as a 409 naming the transport it clashes with. Static impossibility is disabled;
anything schedule-dependent is the server's answer.

## Typed times are in the COMPANY zone, not the browser's

`<input type="datetime-local">` gives a bare wall clock. `zonedLocalToIso(local,
timeZone)` in `lib/datetime.ts` interprets it in the company's zone and returns a
UTC instant; `isoToZonedLocal` is the inverse for populating the input.

`new Date('2026-12-10T07:00')` is **wrong** here — it reads the string in the
browser's zone, so a dispatcher in Vienna planning a Sarajevo company's 07:00
departure would store the wrong instant. That is the bug PRD §9.9 exists to
prevent. The offset is measured at the instant in question, so DST is handled;
verified across 8 zones including UTC+14 and both sides of a spring-forward.

A **calendar date** (a licence expiry) is the opposite case and must NOT be
zone-converted — see the comment in `drivers-page.tsx`.

## Stop writes SET the cache; they don't invalidate it

`useStops` mutations call `queryClient.setQueryData` with the response, because
every stop endpoint returns the **whole ordered route**. Invalidating instead
would show stale sequence numbers for a round trip after an add, remove or
reorder renumbers the siblings.

The transport itself still gets invalidated: its route summary and its
`allowedTransitions` both change when the route does.

Reordering is **up/down buttons, not drag-and-drop** — keyboard- and
screen-reader-accessible without extra work, and it maps directly onto an API
that takes the complete new order.

## Cargo operations render from `allowedOperations`

Which operations can appear at a stop comes from `stop.allowedOperations`,
computed by the backend from the stop's type with the same rule its guard uses.
The UI keeps **no map of stop type to operation** — the same reason it keeps no
copy of the lifecycle table.

`StopCargo` shows what was recorded; `CargoOperationModal` records or finishes
one. Both calls return the whole route, so they reuse the stop cache rule above
— and starting an operation can advance the stop to `in_progress` server-side,
exactly the kind of change a partial response would hide.

"Mark served" **is** disabled while an operation is open, because that is knowable
from data already on the client — unlike an assignment clash, which only the
server can answer. The `title` says why rather than leaving a dead button.

Delivery discrepancy notes are only asked for once a type is chosen, mirroring
the API rule that reporting a problem needs a reason.

## A long list gets a scroll box with a way out

`Expandable` wraps a list that is usually short and occasionally enormous — the
event timeline and the blockchain audit list. Under its `collapseAfter` count it
renders the children untouched; over it, a `max-h-96` scroll area plus a "Show
all N" button that removes the cap entirely. Two states, because the complaints
are symmetrical: a page-long card buries what follows it, and a scroll box you
cannot escape hides half a timeline.

The collapsed box is focusable (`tabIndex=0` with a `role="region"` and a
label), so a keyboard user can scroll it. Expanded, those attributes are
removed — a region that is no longer scrollable should not be a tab stop.

## The tracking screen polls; the timeline does not

`tracking-page.tsx` refetches every 5 seconds, matching the simulator's
interval, because a tracking screen that only updates on navigation tracks
nothing. Everything else fetches on demand.

GPS fixes are **hidden from the timeline by default**: the backend reports how
many it filtered out as `meta.hiddenPositions`, and the card shows a toggle only
when there are some. A feed writing a row every 5 seconds would otherwise make
the operational history unreadable — and the fix is a view filter, never a
missing row.

## Every reference and every stop count looks the same everywhere

`TransportReference` renders a transport's reference — monospaced, never
wrapping, linked to its page — and `StopProgress` renders "n of m served" as
segments. Use them wherever either appears (tables, cards, the activity feed,
report cells) instead of formatting one inline: a reference that wraps into
"TR-2026-" / "0001" in one table and not another was the first thing the
redesign found.

Plates, coordinates and time zones are `font-mono` too. They are codes, not
words.

## The dashboard renders one response, and nothing is mocked

`useDashboard` polls `GET /api/dashboard` every 30 seconds for the whole screen,
so the metrics and the tables under them always describe the same moment.

Every number comes from the tenant's own records. A plausible-looking placeholder
KPI is worse than an absent one, because it reads as authoritative — if a number
is not available, the tile is not drawn.

- **"Needs attention" replaced the delayed-transports table.** It lists open
  exceptions first, then delays, from `activeTransports` and
  `delayedTransports` — both already filtered to journeys under way, so it can
  never disagree with the Delayed tile above it. It is a view of data already
  in the response, not a new query.
- **Ten status bars, one hue.** `StatusDistribution` uses `bg-brand-500` for all
  ten: it is one series, and bar length is the entire encoding. Ten invented
  hues would imply ten categories that mean something.
- **`FleetAvailability` labels every segment in a list beneath the bar.** The
  four-colour palette was validated for colour-vision deficiency, and its tritan
  separation is below the usable floor — so the direct labels are load-bearing,
  not decoration. Chart colours live in `--color-chart-*` tokens, validated
  against both surfaces.

## The live fleet map is Leaflet, and it owns its own query

`components/map/LiveMap.tsx` sits on the dashboard and polls
`GET /api/tracking/fleet` every 5 seconds through `useFleet` — matched to the
GPS simulator's write rate, because polling faster than positions are written
only spends requests on unchanged data.

**It is not part of `useDashboard`.** That one request is the whole dashboard
and refetches every 30 seconds. Two queries also mean a failing map renders an
error inside its own card instead of taking the page's numbers down with it.

- **Leaflet + react-leaflet, raster tiles from OpenStreetMap.** No account, no
  API key, ~45KB gzipped, and no WebGL. OSM's usage policy rules out production
  volume, so the tile URL is one constant behind `VITE_MAP_TILE_URL` — swapping
  to a paid or self-hosted provider is a one-line change. Attribution is a
  licence condition, so it is styled to be readable, never hidden.
- **`leaflet/dist/leaflet.css` is imported at the top of `index.css`.** Not
  optional: without it the panes have no positioning and the map renders as a
  stack of tiles. Leaflet's markup is themed at the bottom of the same file, in
  semantic tokens, because utility classes cannot reach controls and popups it
  creates itself.
- **Dark mode re-tones the raster tiles with one filter** on `.leaflet-tile-pane`
  rather than switching tile provider. One source, one attribution, one thing
  to change. The filter is on the tile pane alone, so markers and routes keep
  their real colours.
- **Markers are `divIcon`s** — plain HTML in `fleetIcons.ts`, so they wear the
  tokens and invert with everything else. It also sidesteps Leaflet's classic
  bundler bug where the default marker's PNGs resolve to the wrong URL.
- **The view is fitted ONCE.** Re-fitting on every poll would snatch the map
  back from anyone who had panned, every five seconds. "Recentre" is how you
  ask for it.
- **A marker transition makes the truck glide** instead of teleporting between
  fixes, suspended during a zoom (Leaflet re-places every marker at once, and
  animating that slides the whole set into place after the map has settled).
  The global `prefers-reduced-motion` rule already zeroes it.
- **Colour never carries status alone.** A delay or exception changes the disc
  colour AND adds a "!" badge, the hover title says it in words, and the list
  beside the map repeats every truck in text — a map is unreadable to a screen
  reader, so that list is the accessible equivalent, not a legend.
- **Both caveats are printed under the map**: routes are straight lines between
  stops rather than driven roads, and any transport that has not reported a
  position is counted and named as not drawn.

## The assistant panel is collapsed, and fires only when asked

`components/dashboard/AssistantPanel.tsx` sits above the live map and posts to
`POST /api/assistant/ask` through `useAssistant`.

- **A mutation, not a query**, although it only reads. There is no cache key
  worth keeping — the same question an hour later has a different answer — and
  every call spends from a daily quota shared across the whole deployment, so
  asking again must be something a person did, never something a refetch does.
- **Collapsed by default.** The dashboard's job is the numbers; this is an
  extra, and an open box invites idle use of a metered resource.
- **The answer is plain text**, rendered with `whitespace-pre-line`. No markdown
  renderer and no dependency: the backend's system instruction forbids markdown
  instead, so `**bold**` never arrives to show up as literal asterisks. If the
  answers start sprouting punctuation, fix the prompt, not this component.
- **`aria-live="polite"` on the answer region.** The reply arrives long after
  the submit, so without it a screen-reader user is never told it came.
- **A 503 is a configuration note, not an error.** It means
  `ASSISTANT_ENABLED=false`, which is the default, so the panel says how to turn
  it on rather than showing a red failure. Nothing in the session payload
  advertises the flag, so the panel cannot know before it asks — a deliberate
  trade against adding a capability field to `/api/auth/me`.
- **The tool names are shown** under each answer ("Read from: live positions"),
  so a reader can see which records it consulted rather than trusting a
  paragraph.
- **The caveat sits under the answer**, in the place someone might act on it:
  answers are generated and can be wrong, so check anything consequential
  against the transport itself. Same habit as the blockchain panel — do not trim
  it to fit a layout.

## Reports render what the backend sends

`reports-page.tsx` has no per-report layout. The response carries `columns` and
`summary`, and `ReportCell` formats each value from its column name and its own
type — a `…At` column is a company-zone timestamp, `minutes` is a duration, a
transport `status` is the same badge it wears everywhere. An eighth report is a
backend change this page would render untouched.

- **The filter bar is shared by all seven**, because the filters describe the
  transports a report is built from, which does not change per report.
- **The date range is converted in the company's zone.** A picked day goes out
  as `zonedLocalToIso(day + 'T00:00')` to `…T23:59:59`, so "6 December" is the
  company's 6 December, and picking one day twice means that day rather than an
  empty range. The screen also states which column the range filtered — the
  backend names it in `dateField` — because "between these dates" means a
  different column for a delivery than for a delay.
- **`truncated` is surfaced, not swallowed.** A capped result says so and says
  to narrow the range. Showing a prefix as if it were the whole report is the
  one failure a report must not have.
- There is **no export button**: Excel/PDF is Phase 2 in §5.4, and a disabled
  button promising it would be a worse answer than its absence.

## `VITE_API_URL` is the proxy's target, not the browser's base URL

In dev the browser must talk to its **own origin** and let `vite.config.ts`
forward `/api/*` to Express. `api.ts` therefore forces an empty base whenever
`import.meta.env.DEV` is true, and only honours `VITE_API_URL` in a production
build, where there is no proxy and the API really is another origin.

This is not belt-and-braces. Vite injects any `VITE_*` variable it finds in its
**process environment** — not just ones in a `.env` file — so a `VITE_API_URL`
exported for the proxy target also reaches the client. The page then calls
`http://localhost:4000` directly, every request becomes cross-origin, and
mutations fail on their CORS preflight while plain GETs keep working. The
symptom reads as "assigning a vehicle is broken"; the cause is that the proxy
is being bypassed. Diagnose it by checking whether the failing URL in the
console is `:5173` (proxy) or `:4000` (bypassed).

## Commands

```bash
npm run dev        # vite dev server
npm run build      # tsc -b && vite build
npm run typecheck  # tsc -b
npm run lint       # oxlint (not ESLint)
```

## What exists today

Authentication, company/member/role management, locations, vehicles, drivers,
transports, stops, cargo operations, tracking, the dashboard and the seven
reports are built. **The PRD §13 build order is complete.**

| Area | Files |
| --- | --- |
| Design system | `index.css` (tokens), `lib/cn.ts`, `providers/ThemeProvider.tsx` + `themeContext.ts`, `hooks/useTheme.ts` |
| Shell | `components/AppShell.tsx`, `Sidebar.tsx`, `Topbar.tsx` |
| Primitives | `Button` `Card` `Badge` `DataTable` `Modal` `Tabs` `Field` `EmptyState` `Skeleton` `Avatar` `PageHeader` `Pagination` `Toolbar` |
| Transports | `pages/transports-page.tsx`, `pages/transport-detail-page.tsx`, `components/transports/{TransportFormModal,AssignmentPanel,StatusActions,TransportTimeline,ReasonModal,StopsPanel,StopFormModal,StopCargo,CargoOperationModal}.tsx`, `hooks/useTransports.ts`, `hooks/useStops.ts`, `lib/transports.ts` |
| Drivers | `pages/drivers-page.tsx`, `components/drivers/DriverFormModal.tsx`, `hooks/useDrivers.ts`, `lib/drivers.ts` |
| Vehicles | `pages/vehicles-page.tsx`, `components/vehicles/VehicleFormModal.tsx`, `hooks/useVehicles.ts`, `lib/vehicles.ts` |
| Locations | `pages/locations-page.tsx`, `components/locations/LocationFormModal.tsx`, `hooks/useLocations.ts`, `hooks/useDebouncedValue.ts` |
| Auth | `providers/AuthProvider.tsx` + `authContext.ts`, `hooks/useAuth.ts`, `lib/sessionEvents.ts`, `components/ProtectedRoute.tsx` |
| Tracking | `pages/tracking-page.tsx` |
| Live map | `components/map/LiveMap.tsx`, `components/map/fleetIcons.ts`, `hooks/useFleet.ts`, `types/tracking.ts` |
| Dashboard | `pages/dashboard-page.tsx`, `components/dashboard/{StatStrip,StatTile,StatusDistribution,FleetAvailability}.tsx`, `hooks/useDashboard.ts` |
| Assistant | `components/dashboard/AssistantPanel.tsx`, `hooks/useAssistant.ts`, `types/assistant.ts` |
| Reports | `pages/reports-page.tsx`, `components/reports/{ReportCell,ReportFilterBar}.tsx`, `hooks/useReport.ts`, `lib/reports.ts`, `types/reports.ts` |
| Shared | `components/Expandable.tsx`, `components/InlineSelect.tsx` (a select inside a table row), `components/transports/{TransportReference,StopProgress}.tsx` |
| Settings | `pages/settings-page.tsx`, `components/settings/{MembersPanel,InviteMemberModal,CompanyProfilePanel}.tsx` |
| Data hooks | `hooks/useMembers.ts`, `hooks/useCompany.ts` |
| Public pages | `pages/login-page.tsx`, `pages/accept-invite-page.tsx` |

Stack decisions are settled: **react-router v7** (declarative `<Routes>`),
**TanStack Query** (one client in `lib/queryClient.ts`, which does **not** retry
4xx), **react-hook-form + zodResolver**, **lucide-react** icons.

Notes that save rediscovery:

- The three-file auth/theme split (context `.ts`, provider `.tsx`, hook) is
  deliberate: a file exporting both a component and a hook breaks Fast Refresh.
- Use **`useWatch`**, not `watch()`, from react-hook-form — oxlint's React
  Compiler rule flags `watch()` as a stale-UI risk.
- **Seed a form from props and remount it with a `key`**, rather than syncing
  with `reset()` in an effect. `LocationFormModal` is keyed on the record id, so
  switching between create and edit remounts with fresh defaults and no cascade.
- Admin-only queries take `{ enabled }` so a non-admin screen never fires a
  request it knows will 403.
- `api()` fires the `unauthorized` event on any 401 **except** `/auth/login`, and
  `AuthProvider` clears the session once for the whole app. Never handle 401 in a
  component.

Local accounts (password `Password123!`): `admin@northwind.test`,
`dispatcher@northwind.test`, `viewer@northwind.test`, `admin@meridian.test`,
`dispatcher@meridian.test`. Sign in as two different companies to eyeball isolation.

## The blockchain panel is read-only, and says what it does not prove

`transports/BlockchainPanel.tsx` lists the transport's anchors and verifies one
against the chain. There is no mutation hook in `hooks/useAnchors.ts` on
purpose: no request can create, retry or delete an anchor, because the backend's
background sweep owns what gets published.

- **`submitted` is a warning tone, not success.** A transaction with no block
  proves nothing yet, and green would overstate what is known. Only `confirmed`
  is evidence, and the Verify button is disabled until then.
- **The verification shows all three digests and the payload**, not just a tick.
  A check nobody can inspect is asking to be trusted, which is the opposite of
  the point.
- **The verdict text carries the caveat** — anchored data is unaltered; the
  event itself is not independently proven. Do not trim that to fit a layout.
- The panel renders a quiet note when nothing is anchored, which is the normal
  state: the feature is off by default and a transport works identically
  without it.

## The drivers list shows who can sign in, and cannot grant it

`drivers-page.tsx` has a read-only "Driver app" column driven by
`driver.hasAccount`. There is **no invite button and no endpoint behind one**:
driver logins are created by a backend seeder
(`seeders/*-demo-driver-logins.js`), not from this screen or any request.

The column stays because a dispatcher still needs to know who can confirm their
own statuses and who cannot. What it deliberately does not expose is the
account itself — `hasAccount` is a boolean derived server-side, and neither the
user id nor the PIN hash ever crosses the wire.
