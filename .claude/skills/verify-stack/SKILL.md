---
name: verify-stack
description: Use when you need proof the whole stack still works — after dependency
  changes, env/config edits, a merge, or before claiming "it runs". Brings up
  Postgres, typechecks and builds both workspaces, and curls the API health route.
  Triggers on "verify the stack", "does everything still work", "smoke test", "check the setup".
---

# Verify the stack

Run these in order and report the **real** output of each. Stop at the first
failure and fix it before continuing — a later step passing does not excuse an
earlier one failing.

## 1. Database

```bash
docker info >/dev/null 2>&1 || open -a Docker   # macOS: start the daemon first
npm run db:up
docker compose ps        # STATUS must read "healthy", not just "running"
```

If the container is `unhealthy`, read `npm run db:logs` before anything else.
A stale volume after a credential change is the usual cause — `npm run db:reset`
fixes it (destroys all local data; ask first).

## 2. Static checks

```bash
npm run typecheck        # both workspaces
npm run lint
```

## 3. Builds

```bash
npm run build
```

Backend emits `backend/dist/`; frontend emits `frontend/dist/`. A Tailwind CSS
bundle under ~5 kB means the `@tailwindcss/vite` plugin is not actually running.

## 4. Runtime

```bash
npm run migrate:status                       # CLI can reach the DB
npm run dev:backend &                        # then:
curl -s localhost:4000/health                # -> {"status":"ok","uptime":...}
```

`[db] connected to …` in the log is the real proof the connection works —
`authenticate()` runs before `listen()`, so a booted server means a live database.

Kill the background server when done.

## 5. Report

State what passed and what failed, with the output. Do not summarize a failure as
a success, and do not skip a step silently — say which you skipped and why.
