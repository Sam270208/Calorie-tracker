"use client";

import { useState } from "react";
import { importBegin, importChunk, importFinish } from "@/app/(app)/settings/data-actions";
import { Button } from "@/components/ui";
import { BACKUP_TABLES, BACKUP_VERSION } from "@/lib/backup";

const CHUNK_BYTES = 900_000; // stay well under the request size limit

export function ImportData() {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (file: File) => {
    setBusy(true);
    try {
      setStatus("Reading file…");
      const data = JSON.parse(await file.text());
      if (data?.app !== "ember" || data.version !== BACKUP_VERSION || typeof data.tables !== "object") {
        throw new Error("This is not an Ember backup file.");
      }
      const counts = BACKUP_TABLES.map((t) => (Array.isArray(data.tables[t]) ? data.tables[t].length : 0));
      const total = counts.reduce((a, b) => a + b, 0);
      if (!confirm(`Replace everything in the app with this backup (${total.toLocaleString()} rows, exported ${String(data.exportedAt).slice(0, 10)})? This cannot be undone.`)) {
        setStatus(null);
        return;
      }
      await importBegin();
      let done = 0;
      for (const t of BACKUP_TABLES) {
        const rows: unknown[] = Array.isArray(data.tables[t]) ? data.tables[t] : [];
        let batch: unknown[] = [];
        let size = 0;
        for (const row of rows) {
          const bytes = JSON.stringify(row).length;
          if (batch.length && (size + bytes > CHUNK_BYTES || batch.length >= 1000)) {
            await importChunk(t, batch);
            done += batch.length;
            setStatus(`Restoring… ${done.toLocaleString()} of ${total.toLocaleString()} rows`);
            batch = [];
            size = 0;
          }
          batch.push(row);
          size += bytes;
        }
        await importChunk(t, batch);
        done += batch.length;
      }
      await importFinish();
      setStatus(`Restored ${total.toLocaleString()} rows.`);
    } catch (e) {
      setStatus(`Import stopped: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <label className="inline-block">
        <span className="sr-only">Choose backup file</span>
        <input
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) run(f);
          }}
          className="hidden"
          id="import-file"
        />
        <Button type="button" disabled={busy} onClick={() => document.getElementById("import-file")?.click()}>
          {busy ? "Working…" : "Import JSON backup"}
        </Button>
      </label>
      {status && (
        <p role="status" className="mt-2 text-sm text-muted">
          {status}
        </p>
      )}
    </div>
  );
}
