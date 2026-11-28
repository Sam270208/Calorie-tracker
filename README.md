# Ember

Personal nutrition + strength training tracker (single user). Next.js App Router, TypeScript, Tailwind, Prisma, Postgres.

## Run locally

```bash
cp .env.example .env      # set DATABASE_URL, DATABASE_URL_UNPOOLED, APP_PASSWORD
npm install
npx prisma migrate dev
npm run dev
```

## Deploy (Vercel)

1. Import the repo as a Vercel project.
2. Storage → Create Database → Supabase (or Neon), connect it to the project. The app reads `DATABASE_URL` or the `POSTGRES_*` variables these set.
3. Add the `APP_PASSWORD` environment variable.
4. Deploy. `npm run build` applies migrations, then builds.

All dates are Australia/Sydney calendar days.
