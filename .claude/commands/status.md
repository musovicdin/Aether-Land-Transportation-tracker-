---
description: Show the live state of the repo — git, Docker, Postgres, migrations.
allowed-tools: Bash(git status:*), Bash(git log:*), Bash(docker compose ps:*), Bash(npm run:*)
---

Here is the current state of the Aether project.

## Git

!`git status --short --branch 2>&1 | head -30`

Recent commits:

!`git log --oneline -8 2>&1`

## Containers

!`docker compose ps 2>&1`

## Migrations

!`npm run migrate:status --workspace backend 2>&1 | tail -20`

---

Summarise this in a few lines: what branch I'm on, whether the working tree is
dirty, whether Postgres is healthy, and whether any migrations are pending.
Flag anything that needs attention — an unhealthy container, pending migrations,
or uncommitted work that looks unintentional. If everything is clean, say so in
one line and stop; do not pad the answer.
