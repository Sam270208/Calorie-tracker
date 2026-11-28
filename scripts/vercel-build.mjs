// Build entry used on Vercel (and locally via `npm run build`).
// Generates the Prisma client, applies migrations when a database is
// configured, then builds Next.js.
import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

// Vercel Postgres (Neon) exposes several names; accept the common ones.
process.env.DATABASE_URL ||= process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL || "";
process.env.DATABASE_URL_UNPOOLED ||=
  process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || "";

run("npx prisma generate");
if (process.env.DATABASE_URL) {
  run("npx prisma migrate deploy");
} else {
  console.warn("\n[build] DATABASE_URL is not set, skipping migrations. The app will show a setup screen.\n");
}
run("npx next build");
