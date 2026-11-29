"use client";

import { useState, useTransition } from "react";
import { Check, ChevronDown, Copy, Download, ExternalLink, Smartphone } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { HealthSyncButton } from "@/components/wearables/HealthSyncButton";
import { createIngestToken, revokeIngestToken } from "./actions";

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-1 text-[12px] font-medium text-faint">{label}</div>
      <div className="flex items-center gap-2 rounded-xl bg-raised py-1.5 pl-3.5 pr-1.5">
        <code className="min-w-0 flex-1 truncate font-mono text-[13px]">{value}</code>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/8 px-3 text-[13px] font-medium hover:bg-white/12"
        >
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

const summaryCls = "flex min-h-12 cursor-pointer select-none list-none items-center justify-between gap-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden";
const chev = <ChevronDown size={18} aria-hidden className="shrink-0 text-faint transition-transform duration-200 group-open/s:rotate-180" />;

const APP_STORE = "https://apps.apple.com/app/health-auto-export-json-csv/id1115567069";

// Health Auto Export fills in a whole automation from one link (its documented
// "com.HealthExport://automation" scheme), so setup is a single tap.
const appLink = (url: string, token: string) =>
  `com.HealthExport://automation?url=${url}&name=Ember&headers=x-ember-token,${token}` +
  "&format=json&datatype=healthmetrics&aggregatedata=true&interval=days&syncinterval=hours&syncquantity=1&enabled=true";

/**
 * Automatic sync from Apple Health. This is the route for Luna Ring data until
 * Luna opens its API: the ring writes to Apple Health, and either the Health
 * Auto Export app or a hand-built Shortcut posts the numbers here.
 */
export function ShortcutSetup({ connected, lastSync }: { connected: boolean; lastSync: string | null }) {
  const [token, setToken] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const url = typeof window !== "undefined" ? `${window.location.origin}/api/ingest/health` : "/api/ingest/health";

  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-carbs">
          <Smartphone size={15} aria-hidden /> Apple Health, automatic
        </h2>
        <Badge tone={connected ? "accent" : "neutral"}>{connected ? "Token active" : "Not set up"}</Badge>
      </div>
      <p className="text-[14px] leading-snug text-muted">
        Your iPhone sends sleep, HRV, resting heart rate, steps and weight here on its own. Luna Ring and Hume Band both write to Apple Health, so this covers them too.
      </p>
      {lastSync && <p className="mt-2 text-[13px] text-faint">Last received: {lastSync}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {connected && <HealthSyncButton />}
        <Button variant={connected ? "soft" : "primary"} disabled={pending} onClick={() => start(async () => setToken(await createIngestToken()))}>
          {pending ? "Working…" : connected ? "Create a new token" : "Create my token"}
        </Button>
        {connected && (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              if (confirm("Turn off the token? Syncing stops until you create a new one."))
                start(async () => {
                  await revokeIngestToken();
                  setToken(null);
                });
            }}
          >
            Turn off
          </Button>
        )}
      </div>

      {token && (
        <div className="mt-4 space-y-3 rounded-2xl bg-accent/10 p-4">
          <p className="text-[14px] font-medium text-accent-soft">Your sync link is ready. It is shown only once, so copy it now.</p>
          <CopyRow label="1. Copy your sync link" value={`${url}?token=${token}`} />
          <div>
            <div className="mb-1 text-[12px] font-medium text-faint">2. Add the Shortcut and paste the link when it asks</div>
            <a href="/sync-to-ember.shortcut" className="flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-[15px] font-semibold text-[#1c1100]">
              <Download size={16} aria-hidden /> Add the Shortcut
            </a>
          </div>
          <details>
            <summary className="flex min-h-9 cursor-pointer list-none items-center text-[13px] text-muted">Using the paid app or building your own instead?</summary>
            <div className="mt-2 space-y-3">
              <a href={appLink(url, token)} className="flex h-10 items-center justify-center gap-2 rounded-full bg-white/8 px-5 text-[14px] font-medium hover:bg-white/12">
                Set it up in Health Auto Export <ExternalLink size={14} aria-hidden />
              </a>
              <CopyRow label="Token" value={token} />
              <CopyRow label="URL" value={url} />
            </div>
          </details>
        </div>
      )}

      <details className="group/s mt-4 border-t border-line pt-1">
        <summary className={summaryCls}>Free: the ready-made Shortcut, about 2 minutes{chev}</summary>
        <ol className="mt-2 list-decimal space-y-2.5 pl-5 text-[14px] leading-relaxed text-muted">
          <li>
            On your iPhone, tap <b className="text-fg">{connected ? "Create a new token" : "Create my token"}</b> above, then <b className="text-fg">Copy</b> next to your sync link.
          </li>
          <li>
            Tap <b className="text-fg">Add the Shortcut</b>. Open the download, tap <b className="text-fg">Add Shortcut</b>, and paste the link when it asks.
          </li>
          <li>
            In the Shortcuts app, tap <b className="text-fg">Sync to Ember</b> once. Allow it to read Health and to connect. A notification tells you what was saved.
          </li>
          <li>
            To make it daily: Shortcuts, <b className="text-fg">Automation</b> tab, <b className="text-fg">+</b>, <b className="text-fg">Time of Day</b>, pick a time after you wake up,
            choose <b className="text-fg">Run Immediately</b>, and select “Sync to Ember”.
          </li>
        </ol>
        <p className="mt-3 text-[13px] text-faint">
          It sends steps, sleep, active energy, resting heart rate, weight, HRV and blood oxygen. If it stops with an error about a health type, use the{" "}
          <a href="/sync-to-ember-basic.shortcut" className="text-accent-soft underline-offset-2 hover:underline">
            basic version
          </a>{" "}
          (steps, sleep and active energy only) and tell Claude which type it named.
        </p>
      </details>

      <details className="group/s border-t border-line pt-1">
        <summary className={summaryCls}>Paid: the Health Auto Export app{chev}</summary>
        <ol className="mt-2 list-decimal space-y-2.5 pl-5 text-[14px] leading-relaxed text-muted">
          <li>
            Install{" "}
            <a href={APP_STORE} target="_blank" rel="noreferrer" className="font-medium text-accent-soft underline-offset-2 hover:underline">
              Health Auto Export
            </a>{" "}
            from the App Store, open it once and allow it to read your Health data.
          </li>
          <li>
            Come back here on your iPhone, tap <b className="text-fg">{connected ? "Create a new token" : "Create my token"}</b>, then{" "}
            <b className="text-fg">Set it up in Health Auto Export</b>. The app opens with everything filled in.
          </li>
          <li>
            In the app, check the automation is switched on and save it. Tap <b className="text-fg">Manual Export</b> once to send your first numbers; they appear on this page.
          </li>
        </ol>
        <p className="mt-3 text-[13px] text-faint">
          Sending data automatically is part of that app&apos;s paid Premium tier, after a free trial. It is a separate app from a different developer, so check its price in the
          App Store first.
        </p>
      </details>

      <details className="group/s border-t border-line pt-1">
        <summary className={summaryCls}>Build a Shortcut yourself, about 10 minutes{chev}</summary>
        <ol className="mt-2 list-decimal space-y-2.5 pl-5 text-[14px] leading-relaxed text-muted">
          <li>
            Open the <b className="text-fg">Shortcuts</b> app, tap <b className="text-fg">+</b>, and name it “Sync to Ember”.
          </li>
          <li>
            Add <b className="text-fg">Find Health Samples</b>. Set Type to <b className="text-fg">Steps</b> and add the filter “Start Date is today”. Then add{" "}
            <b className="text-fg">Calculate Statistics</b> set to <b className="text-fg">Sum</b>. Long-press the result and rename it “Steps”.
          </li>
          <li>
            Repeat step 2 for each of these, using <b className="text-fg">Average</b> instead of Sum: <b className="text-fg">Heart Rate Variability</b>,{" "}
            <b className="text-fg">Resting Heart Rate</b>, <b className="text-fg">Blood Oxygen</b>. For <b className="text-fg">Weight</b> use “Latest” (sort by Start Date, limit 1)
            and skip the statistics step.
          </li>
          <li>
            For sleep: <b className="text-fg">Find Health Samples</b> with Type <b className="text-fg">Sleep</b>, filter “Start Date is in the last 1 day” and “Value is Asleep”, then{" "}
            <b className="text-fg">Calculate Statistics</b> with <b className="text-fg">Sum</b> on <b className="text-fg">Duration</b>.
          </li>
          <li>
            Add <b className="text-fg">Get Contents of URL</b>. Paste the URL above. Set Method to <b className="text-fg">POST</b>. Under Headers add{" "}
            <code className="rounded bg-raised px-1.5 py-0.5 text-[12px] text-fg">Authorization</code> with the value{" "}
            <code className="rounded bg-raised px-1.5 py-0.5 text-[12px] text-fg">Bearer YOUR_TOKEN</code>.
          </li>
          <li>
            Set Request Body to <b className="text-fg">JSON</b> and add these text fields, picking the matching result from the steps above as each value:{" "}
            {["steps", "hrv", "resting_hr", "spo2", "weight_kg", "sleep"].map((k) => (
              <code key={k} className="mr-1 rounded bg-raised px-1.5 py-0.5 text-[12px] text-fg">
                {k}
              </code>
            ))}
            . Add one more text field <code className="rounded bg-raised px-1.5 py-0.5 text-[12px] text-fg">source</code> with the value{" "}
            <code className="rounded bg-raised px-1.5 py-0.5 text-[12px] text-fg">luna</code>.
          </li>
          <li>Run it once. You should see a reply starting with “ok: true”, and the numbers appear on this page.</li>
          <li>
            To make it automatic: Shortcuts, <b className="text-fg">Automation</b> tab, <b className="text-fg">+</b>, <b className="text-fg">Time of Day</b>, pick a time after you
            wake up, choose <b className="text-fg">Run Immediately</b>, and select “Sync to Ember”.
          </li>
        </ol>
        <p className="mt-3 text-[13px] text-faint">
          The endpoint is forgiving about format: it accepts numbers with units, several samples on separate lines, sleep as hours, minutes or 7:24, and blood oxygen as 0.97 or
          97. Any field you leave out is simply skipped.
        </p>
      </details>
    </section>
  );
}
