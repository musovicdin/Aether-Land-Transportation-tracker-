# Aether design system

Reference catalogue. The **binding rules** live in `frontend/CLAUDE.md`; this
file is the lookup detail, read on demand.

Visual reference: [`danilo62x/fleet-react`](https://github.com/danilo62x/fleet-react)
(MIT) informed the layout and component vocabulary. **Inspiration only — none of
its code is copied**, and we diverge deliberately on brand colour, token
architecture and accessibility (see "Where we diverge").

## Tokens

`frontend/src/index.css` defines two layers, and the distinction is the whole
point of the system.

### 1. Palette — fixed, never redefined

`brand-25…950`, `gray-25…950` (+ `gray-raised`), `success-*`, `warning-*`,
`error-*`, `info-*`.

Reach for these only inside a semantic token or a status map.

### 2. Semantic — redefined under `.dark`

| Token | Light | Dark | Use for |
| --- | --- | --- | --- |
| `canvas` | `#f3f4f7` | `#0e1422` | page background |
| `surface` | `#ffffff` | `#151c2c` | cards, modals, table bodies |
| `surface-subtle` | `#f8f9fb` | `#1a2234` | table headers, inset panels |
| `surface-hover` | `#f1f3f6` | `#212a3e` | row and control hovers |
| `fg-heading` | `#0e1525` | `#f3f5f9` | headings, key values |
| `fg` | `#3a4356` | `#c9d0dc` | body text |
| `fg-muted` | `#5f6b80` | `#97a1b5` | labels, secondary text |
| `fg-subtle` | `#8b95a8` | `#6b7690` | placeholders and decoration only — 3.0:1 |
| `border` | `#e3e6ec` | `#242d40` | default lines |
| `border-strong` | `#c9d0dc` | `#344056` | hover/emphasis lines |
| `sidebar*` | `#0b1220`-based | `#080d18`-based | the sidebar is dark ink in **both** themes |

The sidebar tokens are `sidebar`, `sidebar-fg`, `sidebar-fg-muted` (section
labels), `sidebar-fg-active`, `sidebar-active`, `sidebar-hover` and
`sidebar-border`. Nothing inside the sidebar uses the page's `fg-*` tokens —
those are dark text, and the sidebar is dark in light mode too.

Because Tailwind v4 emits `var(--color-surface)` rather than inlining the value,
redefining these under `:root.dark` swaps the whole app — no `dark:` variant
needed on every element. Verified in the built CSS output.

### Elevation and layout

`shadow-xs` → `shadow-xl`, cool-tinted, not pure black. `shadow-sm` is nearly
flat on purpose: cards are separated by their border, and real shadows are kept
for things that float — popovers `shadow-lg`, modals `shadow-xl`.

`--spacing-sidebar` 256px, `--spacing-sidebar-collapsed` 72px, consumed as
`w-sidebar` / `w-sidebar-collapsed`.

### Type

**Geist** (`font-sans`) for the interface and **Geist Mono** (`font-mono`) for
values that are codes rather than words: transport references, plates,
coordinates, time zones. Both are self-hosted through `@fontsource-variable`,
so no request leaves for a font CDN, and both cover Latin Extended (č ć ž đ š).

`font-variant-numeric: tabular-nums` is applied to `th`, `td` and
`[data-numeric]` — figures in tables must align in columns and not jump as
values change.

Display scale for titles and KPI values: `text-display-xs` (24px),
`text-display-sm` (30px), `text-display-md` (36px). Body text uses Tailwind's
default `text-xs` … `text-xl`.

### Shape vocabulary

| Radius | Used for |
| --- | --- |
| `rounded-2xl` | cards, modals |
| `rounded-xl` | icon tiles, inset panels |
| `rounded-lg` | buttons, inputs, nav items |
| `rounded-full` | badges, avatars, dots |

Card padding `p-5 md:p-6`. Grid gaps: `gap-5` between cards, `gap-4` for dense
rows, `gap-6` between page sections.

## Status colour families

Each lifecycle stage owns one hue, so a column of chips reads at a glance —
but the label is always there, because colour is never the only signal.
The map is `TRANSPORT_STATUS_TONES` in `lib/transports.ts`.

| Stage | Statuses | Tone |
| --- | --- | --- |
| Not yet real | `draft` | `outline` (dashed) |
| Preparing | `planned` · `ready_for_dispatch` | `gray` · `sky` |
| Cargo work | `loading` | `violet` |
| Moving | `dispatched` · `in_transit` | `indigo` · `brand` |
| At a stop | `arrived` · `unloading` | `teal` |
| Done | `completed` · `cancelled` | `success` · `error-outline` |

**Amber means delayed, and only that.** Delay and exception are flags shown
*beside* the status (`warning` / `error`), so no status may use those two
tones — a "loading" chip in amber would read as a problem. Priority follows the
same rule: `high` is `indigo`, `urgent` is `error`.

Stops use the same families: `arrived` teal, `in_progress` violet.

## Accessibility floor

Contrast was **measured, not eyeballed**. Every pair below is AA or better:

| Pair | Ratio |
| --- | --- |
| white on `brand-600` | 5.18:1 |
| white on `brand-500` | **4.14:1 — fails, never an action colour** |
| `brand-700` (links) on `surface` | 6.82:1 |
| `fg` on `surface` | 9.92:1 |
| `fg-muted` on `surface` | 5.38:1 |
| `fg-muted` on `canvas` | 4.89:1 |
| `sidebar-fg` on `sidebar` | 8.58:1 |
| `sidebar-fg-muted` on `sidebar` | 5.28:1 |
| dark: `fg-muted` on `surface` | 6.55:1 |
| every badge, light and dark (text on tint) | ≥ 5.38:1 |

Rules:

- One global `:focus-visible` ring (2px `brand-600`, 2px offset). Not opt-in.
- `prefers-reduced-motion` collapses animation and transition durations.
- Status is never conveyed by colour alone — always paired with text.
- Real `<button>`/`<a>`; every input label is wired via `htmlFor`/`id`;
  errors are announced through `aria-describedby` + `aria-invalid`.
- `Modal` has `role="dialog"`, `aria-modal`, a focus trap, focus restore to the
  trigger, Esc to close and body scroll lock.
- `DataTable` emits `scope="col"` headers and an `sr-only` `<caption>`.

## Primitives

All in `frontend/src/components/`. Compose from these; extend rather than fork.

| Component | Notes |
| --- | --- |
| `Button` | `primary` / `secondary` / `ghost` / `danger`; `sm` / `md`; `icon`, `loading` (sets `aria-busy`) |
| `Card`, `CardHeader` | the canonical surface; `padded={false}` when content owns its padding (tables) |
| `Badge` | 12 tones (incl. `violet` `teal` `sky` `indigo`, and `outline` / `error-outline`), optional `dot` / `icon`; contrast-checked |
| `DataTable` | presentational only — see below; `density`, `hideBelow`, `align`, `empty`, `isLoading` |
| `Modal` | portal + full focus management; `sm` / `md` / `lg` |
| `Tabs`, `TabPanel` | real `role="tablist"` semantics, optional counts |
| `TextField`, `SelectField` | label + control + error wired from one generated id |
| `EmptyState` | icon tile + title + description + action |
| `Skeleton`, `SkeletonRows` | loading placeholders sized like real content |
| `Avatar` | initials only; `aria-hidden` because the name is always rendered beside it |
| `PageHeader` | title + description + action; opens every screen |

### Why `DataTable` has no sorting or filtering

The backend owns search, filter, sort and pagination — lists are tenant-scoped
and paginated server-side. A client-side table library would duplicate that and
quietly sort only the page you can see. `DataTable` renders; the server decides.

## Layout

```
AppShell
├── skip-to-content link
├── Sidebar          256px / 72px collapsed, off-canvas under lg, state in localStorage
├── backdrop          (mobile only)
└── column
    ├── Topbar       sticky, company + timezone, theme toggle, user menu
    └── main#main    px-4 py-6 md:px-6 md:py-8, inner max-w-7xl
```

Sidebar sections follow PRD §2: **Operations** (Dashboard, Transportation),
**Insight** (Tracking & Reports), **Administration** (Settings, admin-only).
Role-gated items are hidden, but hiding is convenience — the backend is the
boundary.

## Dark mode

Class-based: `ThemeProvider` toggles `.dark` on `<html>` and sets
`style.colorScheme`. Preference is `light` / `dark` / `system`, persisted to
`localStorage` under `aether.theme`; `system` stays live via a
`matchMedia` listener. Every `localStorage` access is wrapped in `try/catch`
because private browsing throws.

## Where we diverge from the reference

Deliberate improvements, not oversights:

1. **One token layer, not two.** The reference maintains both a Tailwind
   `@theme` palette and a parallel `--tx-*` set. We redefine the semantic tokens
   themselves under `.dark`, so there is a single vocabulary.
2. **`brand-600` for actions.** The reference uses its `brand-500` for primary
   buttons; our `brand-500` measures 4.14:1 against white, so actions use `-600`.
3. **Focus is global, not opt-in.** The reference's `.focus-ring` class had to be
   remembered per input; anything that forgot it had no visible focus.
4. **Modal focus management.** The reference's dialog has no focus trap, no
   focus restore, no `role="dialog"`, and a hardcoded Portuguese `aria-label`.
5. **`prefers-reduced-motion`** is respected; the reference animates regardless.
6. **Tabular numerals** on table and KPI figures.
7. **Compact table density** for long operational lists — dispatchers scan many
   transport rows, which the reference doesn't address.
8. **`lucide-react`** instead of a hand-maintained 28KB `IconBase.tsx`.

Not adopted, and why: Zustand (TanStack Query + Context already cover our needs),
Formik/Yup (we use react-hook-form + zod), i18next (not a requirement yet),
ApexCharts (deferred until the dashboard has real data), PWA.
