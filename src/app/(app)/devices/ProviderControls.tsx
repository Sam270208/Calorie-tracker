"use client";

import { useActionState, useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { btn } from "@/components/ui";
import { connectProvider, syncNow } from "./actions";

export function SyncNowButton() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1.5">
      <button type="button" disabled={pending} onClick={() => start(async () => setMessage(await syncNow()))} className={btn({ variant: "soft" })}>
        <RefreshCw size={16} aria-hidden className={pending ? "animate-spin" : undefined} /> {pending ? "Syncing…" : "Sync now"}
      </button>
      {message && (
        <p role="status" className="max-w-xs text-right text-[12px] text-muted">
          {message}
        </p>
      )}
    </div>
  );
}

/** Connect / disconnect for one provider. When it cannot be connected, the reason is shown by the row, not here. */
export function ConnectButton({ id, connected, disabledReason }: { id: string; connected: boolean; disabledReason?: string }) {
  const [message, action, pending] = useActionState(connectProvider, null);
  return (
    <form action={action} className="flex shrink-0 flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="intent" value={connected ? "disconnect" : "connect"} />
      <button type="submit" disabled={pending || Boolean(disabledReason)} title={disabledReason} className={btn({ variant: connected ? "ghost" : "soft", size: "sm" }, "!h-11 min-w-[6.25rem]")}>
        {pending ? "Working…" : connected ? "Disconnect" : "Connect"}
      </button>
      {message && (
        <p role="status" className="max-w-[12rem] text-right text-[12px] text-faint">
          {message}
        </p>
      )}
    </form>
  );
}
