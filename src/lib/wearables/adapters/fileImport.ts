import type { ApiState, ConnectResult, SyncResult } from "../types";
import { BaseProvider } from "./base";

/**
 * A device whose data arrives through file import (Apple Health export.xml or
 * a CSV from the device's own app). This is the route that works today.
 */
export class FileImportProvider extends BaseProvider {
  readonly kind = "file" as const;
  readonly fileImport = true;

  constructor(
    readonly id: string,
    readonly name: string,
    readonly description: string,
    private readonly metrics: string[],
    readonly api: ApiState,
  ) {
    super();
  }

  listMetrics() {
    return this.metrics;
  }

  async connect(): Promise<ConnectResult> {
    await this.setStatus("connected", "Ready for file imports");
    return { ok: true, message: `${this.name} is ready. Import a file to bring data in.` };
  }

  async sync(): Promise<SyncResult> {
    return { ok: true, attempted: false, message: `${this.name}: file import only, nothing to pull automatically.` };
  }
}
