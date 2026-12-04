---
name: prisma-change
description: Change Ember's database schema (add or alter a model/column) with a Prisma migration. Use whenever a feature needs `prisma/schema.prisma` to change.
---

# Prisma change

1. Edit `prisma/schema.prisma`. Keep existing data safe: new columns get a default or are optional.
2. Create the migration locally: `npx prisma migrate dev --name <short_snake_name>`. This writes `prisma/migrations/<timestamp>_<name>/migration.sql`. Read the generated SQL and check it doesn't drop or rewrite data unexpectedly.
3. If existing rows need converting (like `20261130000000_active_energy_kj_to_kcal`), put the data update in the same migration and explain it to Sam.
4. Update every reader and writer of the changed model (`grep -rn "<ModelName>" src`), plus `src/lib/backup.ts` / export and import if the data is exported.
5. Run `/pre-pr-checks`.
6. Production: Vercel's build runs `prisma migrate deploy` automatically on deploy. Tell Sam plainly that merging the PR changes the live database, and whether that can be undone.
