import { PrismaClient } from "@prisma/client";

// Vercel Postgres (Neon) may only provide POSTGRES_* names; map them once.
process.env.DATABASE_URL ||= process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL || "";
process.env.DATABASE_URL_UNPOOLED ||=
  process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || "";

// Pages ask for several things at once, so one connection is a queue. The
// database sits behind a pooler, which makes a handful of connections safe.
function withPool(url: string): string {
  if (/[?&]connection_limit=\d+/.test(url)) return url.replace(/([?&]connection_limit=)[1-4](?=&|$)/, (_, key: string) => `${key}5`);
  return `${url}${url.includes("?") ? "&" : "?"}connection_limit=5`;
}
if (process.env.DATABASE_URL) process.env.DATABASE_URL = withPool(process.env.DATABASE_URL);

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export const hasDatabase = () => Boolean(process.env.DATABASE_URL);
