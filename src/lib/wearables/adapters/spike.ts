import type { ConnectResult, SyncResult } from "../types";
import { BaseProvider } from "./base";

/**
 * Spike Technologies Wearables API (optional, not set up).
 *
 * Spike is a B2B aggregator and currently the only API route to live Luna
 * data. It is enterprise priced and needs a sales conversation, so nothing
 * here signs up or calls anything.
 *
 * If I get Spike access later, this adapter is where it goes:
 *   - OAuth 2.0 flow: `connect()` starts the authorisation redirect, a route
 *     handler under /api/wearables/spike/callback exchanges the code, and the
 *     tokens are stored server-side only.
 *   - Webhooks: a route handler receives real-time updates and writes them
 *     through `writeImport` in ../store.ts; `sync()` does a catch-up pull.
 *   - Endpoints and payloads must come from Spike's own documentation.
 */
export class SpikeProvider extends BaseProvider {
  readonly id = "spike";
  readonly name = "Spike API";
  readonly description = "Optional paid aggregator that can relay live Luna data. Not set up.";
  readonly kind = "api" as const;
  readonly fileImport = false;
  readonly api = { state: "not_configured", note: "Optional. Enterprise service, not configured." } as const;
  readonly credentialsEnv = "SPIKE_CLIENT_SECRET";

  listMetrics() {
    return ["sleepMinutes", "sleepScore", "restingHr", "hrv", "spo2", "skinTemp", "steps", "activeKcal"];
  }

  async connect(): Promise<ConnectResult> {
    return { ok: false, message: "Spike is not configured. It is an optional enterprise service and nothing has been signed up for." };
  }

  async sync(): Promise<SyncResult> {
    return { ok: true, attempted: false, message: "Spike: not configured, nothing synced." };
  }
}
