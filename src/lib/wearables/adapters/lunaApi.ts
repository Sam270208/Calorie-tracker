import type { ConnectResult, SyncResult } from "../types";
import { BaseProvider } from "./base";

/**
 * Luna Ring (Noise).
 *
 * Today: Luna has no public API. I am on their API waitlist. Data comes in
 * through file import (Apple Health export, or a CSV from the Luna app).
 *
 * When Luna grants access, this is the only file that needs work:
 *   1. Put the key in the server-side env var named by `credentialsEnv`.
 *   2. Flip `api` to { state: "live" } and implement `connect()` (auth check)
 *      and `sync()` (fetch from Luna's documented endpoints, map the response
 *      to MetricRow[] and hand it to `writeImport` in ../store.ts).
 * Deliberately no HTTP client here: there are no documented endpoints yet,
 * and guessing them would be wrong.
 */
export class LunaProvider extends BaseProvider {
  readonly id = "luna";
  readonly name = "Luna Ring";
  readonly description = "Sleep, heart rate, HRV, body temperature, SpO₂ and activity from the Noise Luna Ring.";
  readonly kind = "api" as const;
  readonly fileImport = true;
  readonly api = { state: "waiting", note: "Luna: waiting on API access" } as const;
  readonly credentialsEnv = "LUNA_API_KEY";

  listMetrics() {
    return ["sleepMinutes", "sleepDeepMinutes", "sleepRemMinutes", "sleepScore", "restingHr", "hrv", "spo2", "skinTemp", "steps", "activeKcal"];
  }

  async connect(): Promise<ConnectResult> {
    await this.setStatus("waiting", "Waiting on API access");
    return { ok: false, message: "Luna has not opened API access yet. Use file import in the meantime." };
  }

  async sync(): Promise<SyncResult> {
    return { ok: true, attempted: false, message: "Luna Ring: API access not available yet, nothing synced." };
  }

  async disconnect(): Promise<void> {
    // Stays in the waiting state: there is no live connection to drop.
    await this.setStatus("waiting", "Waiting on API access");
  }
}
