---
name: pre-pr-checks
description: Run Ember's checks (typecheck, lint, build) before committing a feature or opening a PR. Use when a feature is finished, before "commit", "push" or "open a PR".
---

# Pre-PR checks

From the repo root, in order, stop at the first failure:

```bash
npm run typecheck
npm run lint
npm run build
```

`npm run build` skips migrations when `DATABASE_URL` is unset. That's fine for a check.

Report back in a table (check → pass/fail, first error with file:line). Then:
- Fix failures your change caused. If one was already on the default branch, say so.
- If the same fix fails twice, stop and tell Sam (see "Vibe-coding guardrails" in CLAUDE.md).
- Commit to a feature branch, open a PR, never merge.
- End with the "After launch" note: what could break, what to monitor.
