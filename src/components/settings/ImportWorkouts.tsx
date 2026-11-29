"use client";

import { useState } from "react";
import { importWorkoutHistory } from "@/app/(app)/settings/data-actions";
import { Button } from "@/components/ui";
import { parseWorkoutHistory } from "@/lib/workout-import";

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

/** Bring in workout history exported from another app as a CSV. */
export function ImportWorkouts() {
  const [status, setStatus] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const run = async (file: File) => {
    setBusy(true);
    setSkipped([]);
    try {
      setStatus("Reading file…");
      const parsed = parseWorkoutHistory(await file.text());
      if (parsed.sessions.length === 0) throw new Error("No workouts were found in that file.");
      setStatus(`Importing ${plural(parsed.sessions.length, "workout")}…`);
      const r = await importWorkoutHistory(parsed.sessions);
      setSkipped(parsed.skipped);
      setStatus(
        [
          r.sessions ? `Imported ${plural(r.sessions, "workout")} and ${plural(r.sets, "set")}.` : "No new workouts to import.",
          r.already ? `${plural(r.already, "workout")} already here.` : "",
          r.exercises ? `Added ${plural(r.exercises, "exercise")}.` : "",
          r.weightsSet ? `Set a starting weight for ${plural(r.weightsSet, "program exercise")}.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch (e) {
      setStatus(`Import stopped: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <input
        type="file"
        accept="text/csv,.csv"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) run(f);
        }}
        className="hidden"
        id="import-workouts-file"
      />
      <Button type="button" disabled={busy} onClick={() => document.getElementById("import-workouts-file")?.click()}>
        {busy ? "Working…" : "Import workout history (CSV)"}
      </Button>
      {status && (
        <p role="status" className="mt-2 text-sm text-muted">
          {status}
        </p>
      )}
      {skipped.length > 0 && (
        <details className="mt-1 text-xs text-faint">
          <summary className="cursor-pointer">{plural(skipped.length, "set")} left out</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {skipped.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
