# Ember

Personal nutrition + strength training tracker (single user). Next.js App Router, TypeScript, Tailwind, Prisma, Postgres.

## Run locally

```bash
cp .env.example .env      # set DATABASE_URL, DATABASE_URL_UNPOOLED
npm install
npx prisma migrate dev
npm run dev
```

## Deploy (Vercel)

1. Import the repo as a Vercel project.
2. Storage → Create Database → Supabase (or Neon), connect it to the project. The app reads `DATABASE_URL` or the `POSTGRES_*` variables these set.
3. Deploy. `npm run build` applies migrations, then builds.

## Claude features (optional)

Set `ANTHROPIC_API_KEY` to turn on photo food logging, the coach and "start from my current plan". Without it the rest of the app works as normal. `CLAUDE_MODEL` overrides the model. For local development without a key, `AI_MOCK=1 npm run dev` returns canned answers.

## Apple Health via an iPhone Shortcut

Devices → "Automatic sync from Apple Health" creates a token and shows the steps. The Shortcut posts JSON to `/api/ingest/health` with `Authorization: Bearer <token>`.

All dates are Australia/Brisbane calendar days. Set `NEXT_PUBLIC_EMBER_TZ` (for example `Australia/Melbourne`) to change that.
