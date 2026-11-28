import type { ConnectResult, SyncResult } from "../types";
import { BaseProvider } from "./base";

/**
 * Hume Band (Hume Health).
 *
 * Hume Health publishes no developer API or SDK for the Band, so there is no
 * key to get and nothing to call. (The "Hume API" found online belongs to
 * Hume AI, an unrelated voice AI company. It must never be used here.)
 *
 * Data comes in through file import: the Band syncs to Apple Health, and the
 * Apple Health export carries its records under a "Hume" source name.
 *
 * If Hume Health ever publishes an API: set `api` to live, add the env var
 * name to `credentialsEnv`, and implement `sync()` against their documented
 * endpoints, writing rows through `writeImport` in ../store.ts.
 */
export class HumeProvider extends BaseProvider {
  readonly id = "hume";
  readonly name = "Hume Band";
  readonly description = "Heart rate, HRV, SpO₂, respiratory rate, sleep stages, strain and skin temperature from the Hume Band.";
  readonly kind = "file" as const;
  readonly fileImport = true;
  readonly api = { state: "none", note: "No public API exists for the Hume Band. File import only." } as const;

  listMetrics() {
    return ["sleepMinutes", "sleepDeepMinutes", "sleepRemMinutes", "sleepScore", "restingHr", "hrv", "spo2", "respiratoryRate", "skinTemp", "strain", "steps", "activeKcal"];
  }

  async connect(): Promise<ConnectResult> {
    await this.setStatus("connected", "Ready for file imports");
    return { ok: true, message: "Hume Band is ready. Import an Apple Health export or a CSV to bring data in." };
  }

  async sync(): Promise<SyncResult> {
    return { ok: true, attempted: false, message: "Hume Band: no public API, file import only." };
  }
}
