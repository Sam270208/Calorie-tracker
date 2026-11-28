"use client";

import { useActionState, useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { btn } from "@/components/ui";
import { connectProvider, syncNow } from "./actions";

export function SyncNowButton() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" disabled={pending} onClick={() => start(async () => setMessage(await syncNow()))} className={btn({ variant: "soft" })}>
        <RefreshCw size={16} aria-hidden className={pending ? "animate-spin" : undefined} /> {pending ? "Syncing…" : "Sync now"}
      </button>
      {message && (
        <p role="status" className="max-w-xs text-right text-xs text-muted">
          {message}
        </p>
      )}
    </div>
  );
}

export function ConnectButton({ id, connected, disabledReason }: { id: string; connected: boolean; disabledReason?: string }) {
  const [message, action, pending] = useActionState(connectProvider, null);
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="intent" value={connected ? "disconnect" : "connect"} />
      <button type="submit" disabled={pending || Boolean(disabledReason)} title={disabledReason} className={btn({ variant: connected ? "ghost" : "soft", size: "sm" })}>
        {pending ? "Working…" : connected ? "Disconnect" : "Connect"}
      </button>
      {(message || disabledReason) && (
        <p role="status" className="text-xs text-faint">
          {message ?? disabledReason}
        </p>
      )}
    </form>
  );
}
