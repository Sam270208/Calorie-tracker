import { PrismaClient } from "@prisma/client";

// Vercel Postgres (Neon) may only provide POSTGRES_* names; map them once.
process.env.DATABASE_URL ||= process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL || "";
process.env.DATABASE_URL_UNPOOLED ||=
  process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || "";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export const hasDatabase = () => Boolean(process.env.DATABASE_URL);
