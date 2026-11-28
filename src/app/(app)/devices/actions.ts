"use server";

import { revalidatePath } from "next/cache";
import { authToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDay } from "@/lib/dates";
import { getProvider, syncAll } from "@/lib/wearables/registry";
import { writeImport } from "@/lib/wearables/store";
import { FILE_PROVIDER_IDS, type ParsedImport } from "@/lib/wearables/types";

export type ChunkInput = {
  fileProvider: string; // which device/app the file came from
  fileName: string;
  part: number;
  parts: number;
  data: ParsedImport;
  rawText?: string; // original CSV text when it is small enough to keep
};

/** One slice of a confirmed file import. Safe to repeat: every write is an upsert. */
export async function importChunk(input: ChunkInput) {
  if (!FILE_PROVIDER_IDS.includes(input.fileProvider)) throw new Error("Unknown import source");
  const counts = await writeImport({ source: "import", ...input.data });
  // Raw payload, kept next to the normalised rows. For Apple Health this is the
  // per-day aggregate parsed in the browser: the export.xml itself runs to
  // hundreds of MB and is too large to upload or store.
  await db.wearableRawImport.create({
    data: {
      provider: input.fileProvider,
      source: "import",
      fileName: `${String(input.fileName).slice(0, 180)}${input.parts > 1 ? ` (part ${input.part}/${input.parts})` : ""}`,
      payload: { ...input.data, ...(input.rawText ? { rawText: input.rawText.slice(0, 600_000) } : {}) },
    },
  });
  return counts;
}

export async function finishImport(input: { fileName: string; providers: string[]; metrics: number; weights: number; workouts: number }) {
  const now = new Date();
  const bits = [`${input.metrics} daily values`, input.weights ? `${input.weights} weigh-ins` : "", input.workouts ? `${input.workouts} workouts` : ""].filter(Boolean);
  for (const id of new Set(input.providers)) {
    if (!FILE_PROVIDER_IDS.includes(id)) continue;
    const row = await db.wearableProvider.findUnique({ where: { id } });
    await db.wearableProvider.update({
      where: { id },
      data: {
        lastSyncAt: now,
        lastSyncStatus: `Imported from ${String(input.fileName).slice(0, 80)} (${bits.join(", ")} in this file)`,
        // A provider waiting on API access stays "waiting": the file is a stopgap.
        status: row?.status === "waiting" ? "waiting" : "connected",
      },
    });
  }
  revalidatePath("/", "layout");
}

export type ManualValues = { sleepHours?: number | null; restingHr?: number | null; hrv?: number | null; steps?: number | null };

/** Hand-typed metrics for a day. A blank field clears the manual value. */
export async function saveManualMetrics(date: string, values: ManualValues) {
  if (!isDay(date)) throw new Error("Bad date");
  const wanted: [string, number | null | undefined][] = [
    ["sleepMinutes", values.sleepHours != null ? values.sleepHours * 60 : values.sleepHours],
    ["restingHr", values.restingHr],
    ["hrv", values.hrv],
    ["steps", values.steps],
  ];
  const rows = [];
  const clear: string[] = [];
  for (const [metric, v] of wanted) {
    if (v === undefined) continue;
    if (v === null || !Number.isFinite(v) || v <= 0) clear.push(metric);
    else rows.push({ provider: "manual", date, metric, value: Math.round(v * 10) / 10, unit: "" });
  }
  if (clear.length) await db.wearableMetric.deleteMany({ where: { provider: "manual", date, metric: { in: clear } } });
  if (rows.length) {
    await writeImport({ source: "manual", metrics: rows });
    await db.wearableRawImport.create({ data: { provider: "manual", source: "manual", fileName: date, payload: { date, values } } });
    await db.wearableProvider.updateMany({ where: { id: "manual" }, data: { status: "connected", lastSyncAt: new Date(), lastSyncStatus: `Entered for ${date}` } });
  }
  revalidatePath("/", "layout");
}

export async function connectProvider(_prev: string | null, formData: FormData): Promise<string | null> {
  const adapter = getProvider(String(formData.get("id")));
  if (!adapter) return "Unknown provider";
  const res = formData.get("intent") === "disconnect" ? (await adapter.disconnect(), { message: `${adapter.name} disconnected. Imported history is kept.` }) : await adapter.connect();
  revalidatePath("/", "layout");
  return res.message;
}

export async function syncNow(): Promise<string> {
  const { summary } = await syncAll();
  revalidatePath("/", "layout");
  return summary;
}

// ── iPhone Shortcut token ──

/** Create (or replace) the token my Shortcut sends. Shown once; only its hash is stored. */
export async function createIngestToken(): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = "ember_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await db.userSettings.update({ where: { id: 1 }, data: { ingestTokenHash: await authToken(`ingest:${token}`) } });
  revalidatePath("/devices");
  return token;
}

export async function revokeIngestToken() {
  await db.userSettings.update({ where: { id: 1 }, data: { ingestTokenHash: null } });
  revalidatePath("/devices");
}
