---
name: add-component
description: Use when creating or restructuring a React component, page, or hook —
  covers camelCase file naming, reuse, Context vs. prop drilling, custom hooks,
  data fetching through api(), memoization, and Tailwind tokens. Triggers on
  "add a component", "new page", "build the X UI", "create a hook", "new screen".
---

# Add a component

Conventions live in `frontend/CLAUDE.md`; this is the procedure. Use the domain
glossary from the root `CLAUDE.md` for names — `transport`, `stop`, `driver`.

## 0. Where does it belong?

The app's structure is fixed by the PRD: Dashboard · Transportation & Shipments
(All Transports, Create Transport, Vehicles, Drivers, Locations) · Tracking &
Reports (Tracking, History, Reports) · Settings. Place the screen in that tree
rather than inventing a new top-level area.

## 1. Check for reuse first

Before writing anything, look for an existing primitive in `src/components/`.
This app is lists, tables, filters, forms, status badges, and detail panels
repeated across three modules — most new UI should be composition, not new code.

- Covered by a primitive → compose it.
- Nearly covered → extend the primitive. **Do not fork a near-duplicate.**
- Genuinely new → build it, and build it generic enough for the second caller you
  can actually name. Not for imagined ones.

## 2. Place and name it

| Kind | Location | Example file | Export |
| --- | --- | --- | --- |
| Reusable primitive | `src/components/` | `StatusBadge.tsx` | `StatusBadge` |
| Feature component | `src/components/<module>/` | `transports/TransportCard.tsx` | `TransportCard` |
| Provider | `src/providers/` | `AuthProvider.tsx` | `AuthProvider` |
| Context module | `src/providers/` | `authContext.ts` | `AuthContext` |
| Screen / route | `src/pages/` | `transport-list-page.tsx` | `TransportListPage` |
| Hook | `src/hooks/` | `useTransportList.ts` | `useTransportList` |
| Pure helper | `src/lib/` | `formatDuration.ts` | `formatDuration` |

**Components are `PascalCase.tsx` and the filename matches the export exactly.
Pages are `kebab-case.tsx` with a `PascalCase` export.** Everything that is not a
component or a hook stays `camelCase.ts`. Folders are `kebab-case`.

The export is always `PascalCase` regardless of the filename: JSX reads a
lowercase tag as an HTML element, so `<transport-list-page />` would render an
unknown element. One component per file.

Renaming only the case? Do it in **two steps** — `mv a.tsx .tmp && mv .tmp A.tsx`.
macOS is case-insensitive, so a direct `mv` silently does nothing.

## 3. Type the props

A local `type Props` above the component. Type the parameter directly — no
`React.FC`.

```tsx
type Props = {
  transport: Transport
  onSelect: (id: string) => void
}

export function TransportCard({ transport, onSelect }: Props) { … }
```

Destructure readably: several fields get one line each, and don't nest more than
one level deep.

## 4. Decide where the state lives

- **Under ~3 props to pass down → drill them.** Explicit props beat a provider.
- **Reaching 3+ props, or 3+ levels deep, or genuinely app-wide** (signed-in user
  and company, theme, toasts) **→ Context.** One context per concern, exposed via
  a `useX()` hook that throws outside its provider. Never export the raw context.
- **Context is not a cache.** Server data belongs in a fetching hook next to the
  component that needs it.

Borderline? Pick the simpler option and leave a one-line comment saying why.

## 5. Extract a hook when it earns it

Extract when logic is reused, or when hook soup obscures what the component
renders. Return a named object past two values:

```ts
export function useTransportList(filters: TransportFilters) {
  // ...
  return { transports, isLoading, error, refetch }
}
```

One concern per hook. A hook that fetches *and* manages a modal *and* syncs the
URL is three hooks.

## 6. Data through `api()` only

```ts
const { data } = await api<Transport[]>('/api/transports')
```

- Relative paths only — `vite.config.ts` proxies them, so no CORS and no ports.
- `api()` sends the auth cookie (`credentials: 'include'`) and unwraps `{ data }`.
- It throws `ApiError` on non-2xx. Render the error state; don't swallow it.
- A `401` means the session is gone — handled centrally, not per component.
- **Never call `fetch` directly**, and never read or write the auth token. It is
  an httpOnly cookie and invisible to JavaScript by design.

## 7. Render states, all of them

Every data-driven component handles **loading, error, empty, and populated**.
Empty is a real state in a TMS — a company with no transports yet is the first
thing a new tenant sees. Use the shared `EmptyState` primitive rather than an
ad-hoc "No results".

## 7b. Domain display rules

These are correctness issues, not polish:

- **Status** is one of ten values, rendered through `StatusBadge` — never an
  ad-hoc colour map.
- **Delay and exception are separate indicators, not statuses.** A transport can
  be `in_transit` *and* delayed; show both. Never fold "delayed" into the status
  badge.
- **Planned vs. actual times are distinct fields.** Label them explicitly; a
  column headed just "Departure" that holds `actualDepartureAt` misleads the user.
- **Timestamps arrive as UTC ISO strings** and are displayed in the company/user
  timezone, through the one shared formatting helper.
- **Stops are ordered** — render by `sequence` and show completed vs. remaining.
- **Lists paginate server-side.** Search, filter and sort go in the query string;
  never `.filter()` a partial page on the client.
- Permission-gated actions may be hidden, but hiding is convenience only — the
  backend is the boundary.

## 8. Style with semantic tokens

Compose from the primitives in `src/components/` first — `Button` `Card`
`Badge` `DataTable` `Modal` `Tabs` `TextField` `SelectField` `EmptyState`
`Skeleton` `Avatar` `PageHeader`. Merge classes with `cn()` from `src/lib/cn.ts`
so a `className` override actually wins.

**Semantic tokens only.** `bg-surface` / `text-fg` / `text-fg-muted` /
`border-border`, never `bg-white`, `text-gray-500` or `border-slate-200`: a raw
palette colour will not invert in dark mode. The one exception is a deliberate
`dark:` pair inside a status map (see `Badge.tsx`).

**`brand-600` is the action colour**, not `brand-500` — white on `-500` measures
3.24:1 and fails WCAG AA.

Shape vocabulary: `rounded-2xl` cards, `rounded-xl` tiles, `rounded-lg` controls,
`rounded-full` pills. Card padding `p-5 md:p-6`.

Status must never be conveyed by colour alone — always pair it with text. Full
catalogue: `docs/design-system.md`.

## 9. Memoize only where it pays

- `useMemo` for expensive derived work — sorting/filtering/grouping a large
  transport list, aggregating dashboard KPIs. Not for `a + b` or a short `.map()`.
- `useCallback` when the function is another hook's dependency or goes to a
  `React.memo` child. On a plain `onClick`, it does nothing.
- Get the dependency array right. A wrong array is a stale-data bug, which costs
  far more than the render you saved.

## 10. Verify

```bash
npm run typecheck --workspace frontend
npm run lint --workspace frontend
```

Then look at it — `/run` launches the app. A component that typechecks but
renders wrong is not done.

## Checklist

- [ ] Checked for an existing primitive before writing new UI
- [ ] Component is `PascalCase.tsx` matching its export; page is `kebab-case.tsx`
      with a `PascalCase` export; one component per file
- [ ] Props typed with a local `type Props`; no `React.FC`
- [ ] Context vs. drilling decided by the ~3-prop rule
- [ ] Data via `api()` with a relative path; no direct `fetch`
- [ ] Loading, error, empty, and populated states all render
- [ ] Semantic tokens throughout; no raw `gray-*`/`slate-*`/hex in the markup
- [ ] Reused an existing primitive, or extended one, rather than forking
- [ ] Memoization only where it measurably helps, deps array correct
- [ ] Role-based hiding treated as convenience only — never the security boundary
