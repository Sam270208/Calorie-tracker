import { db } from "@/lib/db";
import { FileImportProvider } from "./adapters/fileImport";
import { HumeProvider } from "./adapters/humeApi";
import { LunaProvider } from "./adapters/lunaApi";
import { ManualProvider } from "./adapters/manual";
import { SpikeProvider } from "./adapters/spike";
import type { SyncResult, WearableProvider } from "./types";

// One adapter per device. To add a provider: write an adapter, list it here.
const ADAPTERS: WearableProvider[] = [
  new FileImportProvider(
    "apple_health",
    "Apple Health export",
    "Everything my iPhone collects, including what both bands write to Apple Health. Works today.",
    ["steps", "activeKcal", "sleepMinutes", "sleepDeepMinutes", "sleepRemMinutes", "restingHr", "hrv", "spo2", "respiratoryRate", "skinTemp"],
    { state: "none", note: "Apple Health has no web API. Export from the Health app and import the file." },
  ),
  new HumeProvider(),
  new LunaProvider(),
  new SpikeProvider(),
  new ManualProvider(),
];

export const listProviders = (): WearableProvider[] => ADAPTERS;

export function getProvider(id: string): WearableProvider | undefined {
  return ADAPTERS.find((a) => a.id === id);
}

/** Run sync() on every connected provider. Used by "Sync now" and the daily cron. */
export async function syncAll(): Promise<{ results: (SyncResult & { id: string; name: string })[]; summary: string }> {
  const rows = await db.wearableProvider.findMany({ where: { status: "connected" } });
  const results: (SyncResult & { id: string; name: string })[] = [];
  for (const row of rows) {
    const adapter = getProvider(row.id);
    if (!adapter) continue;
    let result: SyncResult;
    try {
      result = await adapter.sync();
    } catch (e) {
      result = { ok: false, attempted: true, message: `${adapter.name}: sync failed (${e instanceof Error ? e.message : "unknown error"})` };
    }
    if (result.attempted) {
      await db.wearableProvider.update({
        where: { id: row.id },
        data: { lastSyncStatus: result.message, ...(result.ok ? { lastSyncAt: new Date() } : {}) },
      });
    }
    results.push({ ...result, id: adapter.id, name: adapter.name });
  }
  const attempted = results.filter((r) => r.attempted);
  const summary =
    attempted.length === 0
      ? "No live API connections yet, so there is nothing to sync. Use file import or manual entry for now."
      : attempted.map((r) => r.message).join(" ");
  return { results, summary };
}
