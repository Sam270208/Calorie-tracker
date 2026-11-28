import type { ConnectResult, SyncResult } from "../types";
import { BaseProvider } from "./base";

/** Numbers typed in by hand on the day view. Always available. */
export class ManualProvider extends BaseProvider {
  readonly id = "manual";
  readonly name = "Manual entry";
  readonly description = "Type in sleep, resting HR, HRV and steps for any day.";
  readonly kind = "manual" as const;
  readonly fileImport = false;
  readonly api = { state: "none", note: "No API needed." } as const;

  listMetrics() {
    return ["sleepMinutes", "restingHr", "hrv", "steps"];
  }

  async connect(): Promise<ConnectResult> {
    await this.setStatus("connected");
    return { ok: true, message: "Manual entry is on." };
  }

  async sync(): Promise<SyncResult> {
    return { ok: true, attempted: false, message: "Manual entry: nothing to sync." };
  }
}
