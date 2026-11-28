"use server";

import { revalidatePath } from "next/cache";
import { BACKUP_TABLES, SERIAL_TABLES, type BackupTable } from "@/lib/backup";
import { db } from "@/lib/db";

type Delegate = { deleteMany: () => Promise<unknown>; createMany: (args: { data: unknown[]; skipDuplicates?: boolean }) => Promise<unknown> };
const table = (t: string) => {
  if (!BACKUP_TABLES.includes(t as BackupTable)) throw new Error(`Unknown table ${t}`);
  return (db as unknown as Record<string, Delegate>)[t];
};

// Restore runs as: begin (wipe) → chunks (rows, table by table) → finish.
// The browser drives it so a large backup never has to fit in one request.

export async function importBegin() {
  for (const t of [...BACKUP_TABLES].reverse()) await table(t).deleteMany();
}

export async function importChunk(t: string, rows: unknown[]) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  await table(t).createMany({ data: rows, skipDuplicates: true });
}

export async function importFinish() {
  for (const name of Object.values(SERIAL_TABLES)) {
    await db.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"${name}"', 'id'), COALESCE((SELECT MAX(id) FROM "${name}"), 0) + 1, false)`);
  }
  await db.userSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  revalidatePath("/", "layout");
}
