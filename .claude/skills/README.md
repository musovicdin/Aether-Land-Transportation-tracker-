# Skills

A **skill** is a repeatable procedure you teach me once and I follow every time.
Use one when you catch yourself re-explaining the same steps ("to add an endpoint,
first write the migration, then…"). Use `CLAUDE.md` instead for facts and rules
that apply to everything.

The key difference: **`CLAUDE.md` is always in context; skills are not.** Skills
load only when relevant, so detailed procedures belong there — which keeps
`CLAUDE.md` short, and a short `CLAUDE.md` is one that actually gets followed.

## Where to put one

| Location | Scope |
| --- | --- |
| `.claude/skills/<name>/` | whole repo |
| `backend/.claude/skills/<name>/` | listed as `backend:<name>` |
| `frontend/.claude/skills/<name>/` | listed as `frontend:<name>` |

One folder per skill, containing `SKILL.md`. Put helper scripts or long reference
docs in the same folder and link to them from `SKILL.md` — I read those only when
the skill says to, which keeps the context cost low.

## Current skills

| Skill | Use it for |
| --- | --- |
| `verify-stack` | proving the whole stack still runs |
| `backend:add-endpoint` | a new or changed REST endpoint, end to end |
| `backend:db-migration` | any schema change |
| `backend:transport-event` | any status change or operational event (append-only) |
| `backend:tenant-isolation-audit` | checking for cross-company data leaks |
| `frontend:add-component` | a new component, screen, or hook |

## Format

```markdown
---
name: add-endpoint
description: Use when adding a new REST endpoint to the backend — covers the
  migration, model, route, validation, and test. Triggers on "add an endpoint",
  "new route", "expose X over the API".
---

# Add an endpoint

## Steps
1. ...
```

## The two fields

**`name`** — kebab-case, matches the folder name. This is what you type as
`/add-endpoint`.

**`description`** — the single most important line in the file. It is the **only**
part I see before deciding whether to load the skill, so it must say *when to use
this*, not *what it is*.

| ✗ Weak | ✓ Strong |
| --- | --- |
| "Database helper" | "Use when changing the database schema — creating, writing, or rolling back a Sequelize migration. Triggers on 'add a column', 'new table', 'migration'." |
| "Component guidelines" | "Use before creating any React component — covers file placement, props typing, and Tailwind conventions." |

Rules of thumb:

- Start with **"Use when…"** and name the situation.
- List the literal phrases you'd actually type ("Triggers on: …").
- Say when **not** to use it, if it's confusable with another skill.

## Writing the body

- **Imperative steps, in order.** "Run `npm run migrate:status` first" beats
  "migrations should generally be checked."
- **Real commands**, copy-pasteable, with the actual flags.
- **Real code** from this project, using the domain glossary's names.
- **State the failure mode.** "If the `down` is missing, the rollback silently
  no-ops" is worth more than three paragraphs of theory.
- **End with a checklist** for anything with a security or correctness floor.
- **Keep it under ~150 lines.** Longer belongs in a linked reference file.
- Skip anything already in a `CLAUDE.md` — don't restate it, link to it.

## Skills worth adding as the app grows

- `seed-demo-data` — two companies with overlapping-looking data, so tenant leaks
  show up immediately in local work.
- `add-report` — once the seven MVP reports have a settled query shape.
- `add-crud-resource` — the Locations/Vehicles/Drivers screens are the same
  shape three times; worth encoding if a fourth appears.
