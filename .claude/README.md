# `.claude/` — how this repo is wired for Claude Code

```
CLAUDE.md                        ← repo-wide context, always loaded
.claude/
├── settings.json                ← committed, shared permissions
├── settings.local.json          ← your machine only, git-ignored (auto-created)
├── skills/                      ← repo-wide procedures  (README.md explains the format)
│   └── verify-stack/SKILL.md
└── commands/                    ← slash commands (format documented below)
    └── status.md                → /status

frontend/CLAUDE.md               ← loaded when working under frontend/
frontend/.claude/skills/
└── add-component/               → frontend:add-component
backend/CLAUDE.md                ← loaded when working under backend/
backend/.claude/skills/
├── add-endpoint/                → backend:add-endpoint
├── db-migration/                → backend:db-migration
├── transport-event/             → backend:transport-event
└── tenant-isolation-audit/      → backend:tenant-isolation-audit
docs/PRD.md                      ← authoritative product scope
docs/design-system.md            ← UI tokens, primitives, a11y floor
```

## Where the project rules live

| Topic | File |
| --- | --- |
| Full product requirements (authoritative) | `docs/PRD.md` |
| UI tokens, primitives, accessibility floor | `docs/design-system.md` |
| Working scope, domain model, lifecycle, roles, API contract | `CLAUDE.md` |
| Multi-tenancy enforcement, layering, error handling | `backend/CLAUDE.md` |
| Naming, Context vs. drilling, hooks, cookies, memoization | `frontend/CLAUDE.md` |

The **multi-tenancy rule in `backend/CLAUDE.md` is the one with no exceptions** —
every query scoped by `companyId`, enforced in the backend, never the UI alone.

## Which file do I put this in?

| You want to...                                        | Put it in            |
| ----------------------------------------------------- | -------------------- |
| State a fact or rule that always applies              | `CLAUDE.md`          |
| Teach a multi-step procedure I should repeat          | a **skill**          |
| Have a prompt you trigger by name (`/status`)         | a **command**        |
| Pre-approve a tool so I stop asking permission        | `settings.json`      |
| Run something automatically on every edit/commit      | a **hook** (below)   |

The distinction that matters most: **`CLAUDE.md` is always in context, skills are
not.** Skills load only when relevant, so detailed procedures belong there — that
keeps `CLAUDE.md` short, which keeps it actually followed.

## settings.json

`permissions.allow` entries are commands I may run without prompting. The list
here covers the safe, read-only, everyday ones plus `npm run *` and non-destructive
`docker compose`. `deny` blocks reading `.env` and the two genuinely destructive
commands. `ask` forces a prompt on anything that leaves your machine.

To add more: run `/fewer-permission-prompts` after a session or two and it will
propose entries based on what actually got prompted.

Machine-specific overrides go in `.claude/settings.local.json`, which is git-ignored.

## Hooks

Hooks are shell commands the harness runs on events — e.g. `npm run typecheck`
after every file edit, or a formatter on save. **I cannot do this by remembering
to; it has to be configured.** None are set up yet. When you want one, say what
should happen and when ("run oxlint after you edit any frontend file") and the
`/update-config` skill will wire it into `settings.json`.

Worth considering for this repo once things stabilise:

- format/lint on `Edit|Write` under `frontend/src/`
- `npm run typecheck` before any commit
- a reminder to add a migration when a file in `backend/src/models/` changes

## Useful built-ins

| Command                      | What it does                                         |
| ---------------------------- | ---------------------------------------------------- |
| `/init`                      | regenerate `CLAUDE.md` from the codebase             |
| `/code-review`               | review the current diff for bugs                     |
| `/simplify`                  | clean up the changed code (quality, not bugs)        |
| `/security-review`           | security pass over pending changes                   |
| `/fewer-permission-prompts`  | propose a permissions allowlist from your transcripts |
| `/run`                       | launch the app and confirm a change really works     |

## Slash commands

A command is a **prompt you trigger by name**. `.claude/commands/status.md`
becomes `/status`. Reach for one when you keep typing the same request; reach for
a *skill* instead when you want me to follow a procedure automatically, without
you having to remember to invoke it.

### Format

```markdown
---
description: One line shown in the command menu.
argument-hint: <resource-name>        # shown as you type the command
allowed-tools: Bash(npm run:*), Read  # optional: extra tools, just for this command
model: sonnet                         # optional: force a cheaper/faster model
---

Everything below the frontmatter is the prompt.
```

### Substitutions available in the body

| Syntax | Becomes |
| --- | --- |
| `$ARGUMENTS` | everything typed after the command name |
| `$1`, `$2`, … | individual whitespace-separated arguments |
| `` !`command` `` | the **output** of that shell command, run before I see the prompt |
| `@path/to/file` | the contents of that file, inlined |

The `` !`command` `` form is the powerful one — it lets a command gather live
state (git status, container health, migration status) and hand it to me as
context rather than making me go fetch it.

### Current commands

| Command | Does |
| --- | --- |
| `/status` | live repo state: git, Docker, Postgres, pending migrations |

### Ideas worth adding for this project

<!-- Delete these once you've written the ones you want. -->

- `/slice <entity>` — a full vertical slice for a TMS entity: migration → model →
  service → controller → route → list screen, following the layering rules.
- `/tenant-check` — run the `backend:tenant-isolation-audit` skill over the diff.
- `/fresh` — `db:reset` + `migrate` + `seed`, then confirm health.
- `/pr` — summarise the branch diff into a PR description.
