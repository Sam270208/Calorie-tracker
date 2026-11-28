import { db } from "@/lib/db";
import type { ApiState, ConnectResult, ProviderKind, SyncResult, WearableProvider } from "../types";

/** Shared plumbing: every adapter keeps its status in the WearableProvider table. */
export abstract class BaseProvider implements WearableProvider {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly description: string;
  abstract readonly kind: ProviderKind;
  abstract readonly fileImport: boolean;
  abstract readonly api: ApiState;
  readonly credentialsEnv?: string;

  abstract listMetrics(): string[];
  abstract connect(): Promise<ConnectResult>;
  abstract sync(): Promise<SyncResult>;

  protected async setStatus(status: string, lastSyncStatus?: string) {
    await db.wearableProvider.upsert({
      where: { id: this.id },
      create: { id: this.id, name: this.name, status, lastSyncStatus: lastSyncStatus ?? "" },
      update: { status, ...(lastSyncStatus != null ? { lastSyncStatus } : {}) },
    });
  }

  async disconnect(): Promise<void> {
    // Imported history is kept; disconnecting only stops new data coming in.
    await this.setStatus("disconnected", "Disconnected");
  }

  async lastSyncAt(): Promise<Date | null> {
    const row = await db.wearableProvider.findUnique({ where: { id: this.id } });
    return row?.lastSyncAt ?? null;
  }
}
