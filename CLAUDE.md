@AGENTS.md
@MEMORY.md

# Ember

Personal nutrition + strength-training tracker in the style of MacroFactor, for one user (Sam). Food logging with macros and weekly targets, workouts and programs, progress and body weight, and wearable/Apple Health data driving a morning Readiness check. Optional Claude features: photo food logging, coach chat, plan import.

## Tech stack
- Next.js 16 App Router, React 19, TypeScript. Next 16 differs from older versions: read `node_modules/next/dist/docs/` before writing Next code.
- Tailwind CSS 4, theme tokens in `src/app/globals.css` (dark theme, amber accent `--color-accent: #ff9f0a`). Framer Motion, Recharts, lucide icons.
- Prisma 6 + Postgres (Supabase or Neon on Vercel). Schema `prisma/schema.prisma`, migrations `prisma/migrations/`.
- Anthropic SDK (`src/lib/ai/`), off unless `ANTHROPIC_API_KEY` is set. `AI_MOCK=1` gives canned answers for free.
- Apple Health via an iPhone Shortcut posting to `/api/ingest/health` (`tools/shortcut/`).
- Dates are Australia/Brisbane calendar days unless `NEXT_PUBLIC_EMBER_TZ` is set.

## Commands
```bash
cp .env.example .env        # Sam fills in DATABASE_URL etc.; .env is git-ignored
npm install                 # also runs prisma generate
npx prisma migrate dev      # apply migrations locally
npm run dev                 # http://localhost:3000
AI_MOCK=1 npm run dev       # Claude features without a key or cost
npm run typecheck           # tsc --noEmit
npm run lint                # eslint
npm run build               # prisma generate, migrate deploy (only if DATABASE_URL is set), next build
```
There is no test runner yet. Typecheck + lint + build is the gate before a PR (the `/pre-pr-checks` skill).

## Standing rules (Sam's)
- Never merge, publish, post or send anything without Sam saying so. Open PRs; never merge. Never commit to `main`.
- Never invent data, links, prices or claims. Verify every repo link and install command before running it.
- Never enter payment details anywhere. Free tiers only unless Sam approves a cost first.
- API keys only go in a local git-ignored `.env` that Sam fills in. Never write a key into a committed file, never print one.
- Never point pentesting or bug-hunting tools at a site Sam doesn't own or isn't authorised to test.
- If two tools do the same job, install only one.

## Vibe-coding guardrails
- One micro-feature per step: build it, verify it, then move on.
- Commit after every working feature.
- Before building any new screen, draw a rough wireframe in plain text and get Sam's OK first.
- If the same fix has failed twice, stop. Tell Sam to start a fresh session and give Sam a short summary to paste in, instead of hammering the same approach.
- After a feature is done, add a short "After launch" note: what could break, what to monitor.

## Skills in this repo (`.claude/skills/`)
- `pre-pr-checks`: typecheck, lint and build before a PR.
- `prisma-change`: change the database schema with a migration.
- `ui-screen`: build or change a screen in Ember's look (wireframe first).
