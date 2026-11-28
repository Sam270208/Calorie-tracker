"use client";

import { useMemo, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { Badge, Button, Field, Select, btn } from "@/components/ui";
import { addDays, fmtDay } from "@/lib/dates";
import {
  CSV_TARGETS,
  csvToImport,
  filterSince,
  guessSleepUnit,
  parseAppleHealth,
  parseCsv,
  suggestMapping,
  summarise,
  type CsvTable,
  type SleepUnit,
} from "@/lib/wearables/parse";
import type { ParsedImport } from "@/lib/wearables/types";
import { finishImport, importChunk } from "./actions";

type Stage =
  | { name: "idle" }
  | { name: "parsing"; pct: number; records: number }
  | { name: "apple"; fileName: string; parsed: ParsedImport }
  | { name: "csv"; fileName: string; text: string; table: CsvTable; mapping: string[]; sleepUnit: SleepUnit; device: string }
  | { name: "importing"; done: number; total: number }
  | { name: "done"; message: string }
  | { name: "error"; message: string };

const CHUNK = 1500;
const RANGES = [
  { value: "all", label: "Everything in the file" },
  { value: "365", label: "Last 12 months" },
  { value: "90", label: "Last 90 days" },
  { value: "30", label: "Last 30 days" },
];

export function ImportFlow({ today, providerNames, metricLabels }: { today: string; providerNames: Record<string, string>; metricLabels: Record<string, string> }) {
  const [stage, setStage] = useState<Stage>({ name: "idle" });
  const [range, setRange] = useState("all");
  const inputRef = useRef<HTMLInputElement>(null);
  const since = range === "all" ? null : addDays(today, -Number(range));

  const onFile = async (file: File) => {
    try {
      const isXml = /\.xml$/i.test(file.name) || file.type.includes("xml");
      if (/\.zip$/i.test(file.name)) {
        setStage({ name: "error", message: "That is the zipped export. Unzip it first, then choose the export.xml inside." });
        return;
      }
      if (isXml) {
        setStage({ name: "parsing", pct: 0, records: 0 });
        const parsed = await parseAppleHealth(file, (p) => setStage({ name: "parsing", pct: p.total ? Math.round((p.bytes / p.total) * 100) : 0, records: p.records }));
        setStage({ name: "apple", fileName: file.name, parsed });
      } else {
        const text = await file.text();
        const table = parseCsv(text);
        if (table.headers.length < 2 || table.rows.length === 0) {
          setStage({ name: "error", message: "Could not read any rows from that file. It needs a header row and at least one data row." });
          return;
        }
        const mapping = suggestMapping(table.headers);
        const lower = file.name.toLowerCase();
        const device = lower.includes("luna") || lower.includes("noise") ? "luna" : lower.includes("hume") ? "hume" : "hume";
        setStage({ name: "csv", fileName: file.name, text, table, mapping, sleepUnit: guessSleepUnit(table, mapping), device });
      }
    } catch (e) {
      setStage({ name: "error", message: e instanceof Error ? e.message : "Could not read that file." });
    }
  };

  const csvResult = useMemo(
    () => (stage.name === "csv" ? csvToImport(stage.table, stage.mapping, stage.device, stage.sleepUnit) : null),
    [stage],
  );
  const base: ParsedImport | null = stage.name === "apple" ? stage.parsed : csvResult;
  const ready = useMemo(() => (base ? filterSince(base, since) : null), [base, since]);
  const summary = useMemo(() => (ready ? summarise(ready) : null), [ready]);
  const total = ready ? ready.metrics.length + ready.weights.length + ready.workouts.length : 0;

  const confirm = async () => {
    if (!ready || (stage.name !== "apple" && stage.name !== "csv")) return;
    const fileName = stage.fileName;
    const fileProvider = stage.name === "apple" ? "apple_health" : stage.device;
    const rawText = stage.name === "csv" && stage.text.length < 500_000 ? stage.text : undefined;
    // Slice the aggregates so each request stays small.
    const parts: ParsedImport[] = [];
    for (let i = 0; i < ready.metrics.length; i += CHUNK) parts.push({ metrics: ready.metrics.slice(i, i + CHUNK), weights: [], workouts: [] });
    if (parts.length === 0) parts.push({ metrics: [], weights: [], workouts: [] });
    parts[0].weights = ready.weights;
    parts[0].workouts = ready.workouts.slice(0, 5000);
    try {
      let newWorkouts = 0;
      for (let i = 0; i < parts.length; i++) {
        setStage({ name: "importing", done: i, total: parts.length });
        const res = await importChunk({ fileProvider, fileName, part: i + 1, parts: parts.length, data: parts[i], rawText: i === 0 ? rawText : undefined });
        newWorkouts += res.workouts;
      }
      const providers = [fileProvider, ...ready.metrics.map((m) => m.provider), ...ready.workouts.map((w) => w.provider)];
      await finishImport({ fileName, providers, metrics: ready.metrics.length, weights: ready.weights.length, workouts: ready.workouts.length });
      const skipped = ready.workouts.length - newWorkouts;
      setStage({
        name: "done",
        message: `Imported ${ready.metrics.length.toLocaleString("en-AU")} daily values, ${ready.weights.length} weigh-ins and ${newWorkouts} workouts${skipped > 0 ? ` (${skipped} workouts were already here)` : ""}. Importing the same file again never creates duplicates.`,
      });
    } catch (e) {
      setStage({ name: "error", message: `The import stopped part way: ${e instanceof Error ? e.message : "unknown error"}. It is safe to run it again.` });
    }
  };

  const reset = () => {
    setStage({ name: "idle" });
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept=".xml,.csv,.txt,text/xml,text/csv,application/xml"
        className="sr-only"
        id="wearable-file"
        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
      />

      {(stage.name === "idle" || stage.name === "done" || stage.name === "error") && (
        <div>
          {stage.name === "done" && (
            <p role="status" className="mb-3 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-accent-soft">
              {stage.message}
            </p>
          )}
          {stage.name === "error" && (
            <p role="alert" className="mb-3 rounded-xl border border-line bg-white/6 px-3 py-2 text-sm">
              {stage.message}
            </p>
          )}
          <label htmlFor="wearable-file" className={btn({ variant: "primary" }, "cursor-pointer")}>
            <FileUp size={17} aria-hidden /> Choose a file
          </label>
          <ul className="mt-3 space-y-1 text-sm text-muted">
            <li>
              <span className="text-fg">Apple Health:</span> Health app → profile picture → Export All Health Data, unzip, pick <code className="text-fg">export.xml</code>. Hume and Luna records inside are recognised by their source name.
            </li>
            <li>
              <span className="text-fg">CSV:</span> any daily export from the Hume or Luna app. You choose what each column means before anything is saved.
            </li>
          </ul>
          <p className="mt-2 text-xs text-faint">Files are read on this device. Only the daily totals are uploaded.</p>
        </div>
      )}

      {stage.name === "parsing" && (
        <div role="status">
          <div className="mb-2 text-sm">Reading the export… {stage.pct}%</div>
          <div className="h-2 overflow-hidden rounded-full bg-white/8">
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${stage.pct}%` }} />
          </div>
          <div className="mt-2 text-xs text-faint">{stage.records.toLocaleString("en-AU")} relevant records so far. Large exports can take a minute.</div>
        </div>
      )}

      {stage.name === "importing" && (
        <div role="status" className="text-sm">
          Saving… part {stage.done + 1} of {stage.total}
        </div>
      )}

      {stage.name === "csv" && (
        <div className="mb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="This file is from">
              <Select value={stage.device} onChange={(e) => setStage({ ...stage, device: e.target.value })}>
                <option value="hume">Hume Band</option>
                <option value="luna">Luna Ring</option>
                <option value="apple_health">Apple Health / other</option>
              </Select>
            </Field>
            {stage.mapping.some((m) => m.startsWith("sleep") && m !== "sleepScore") && (
              <Field label="Sleep columns are in">
                <Select value={stage.sleepUnit} onChange={(e) => setStage({ ...stage, sleepUnit: e.target.value as SleepUnit })}>
                  <option value="hours">Hours</option>
                  <option value="minutes">Minutes</option>
                  <option value="seconds">Seconds</option>
                </Select>
              </Field>
            )}
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-muted">What each column holds</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {stage.table.headers.map((h, i) => (
                <label key={i} className="flex items-center gap-2 rounded-xl border border-line bg-white/4 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-sm" title={h}>
                    {h || `Column ${i + 1}`}
                    <span className="ml-2 text-xs text-faint">{stage.table.rows[0]?.[i]}</span>
                  </span>
                  <select
                    aria-label={`Meaning of column ${h}`}
                    value={stage.mapping[i]}
                    onChange={(e) => {
                      const mapping = [...stage.mapping];
                      // each role belongs to one column
                      if (e.target.value !== "ignore") mapping.forEach((m, j) => m === e.target.value && (mapping[j] = "ignore"));
                      mapping[i] = e.target.value;
                      setStage({ ...stage, mapping });
                    }}
                    className="rounded-lg border border-line bg-white/5 px-2 py-1 text-sm"
                  >
                    {CSV_TARGETS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {!stage.mapping.includes("date") && <p className="mt-2 text-sm text-accent-soft">Pick which column is the date to continue.</p>}
            {csvResult && csvResult.skippedRows > 0 && stage.mapping.includes("date") && (
              <p className="mt-2 text-xs text-faint">{csvResult.skippedRows} rows have a date I could not read and will be skipped.</p>
            )}
          </div>
        </div>
      )}

      {(stage.name === "apple" || stage.name === "csv") && ready && summary && (
        <div>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs text-muted">Preview of</div>
              <div className="font-medium">{stage.fileName}</div>
            </div>
            <Field label="Import range">
              <Select value={range} onChange={(e) => setRange(e.target.value)} className="!py-1.5">
                {RANGES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {total === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-3 py-4 text-sm text-muted">Nothing to import with these settings.</p>
          ) : (
            <>
              <p className="text-sm text-muted">
                {summary.from && summary.to && (
                  <>
                    <span className="text-fg">
                      {fmtDay(summary.from, { day: "numeric", month: "short", year: "numeric" })} to {fmtDay(summary.to, { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                    {" · "}
                  </>
                )}
                {summary.weights} weigh-ins · {summary.workouts} workouts
              </p>
              <div className="mt-3 space-y-3">
                {summary.byProvider.map((p) => (
                  <div key={p.provider} className="rounded-xl border border-line bg-white/4 p-3">
                    <div className="mb-2 text-sm font-medium">{providerNames[p.provider] ?? p.provider}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {p.metrics.map((m) => (
                        <Badge key={m.metric}>
                          {metricLabels[m.metric] ?? m.metric}: {m.days} {m.days === 1 ? "day" : "days"}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="scroll-thin mt-3 overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Most recent values that would be imported</caption>
                  <thead className="text-xs text-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Date</th>
                      <th className="px-3 py-2 font-medium">Source</th>
                      <th className="px-3 py-2 font-medium">Metric</th>
                      <th className="px-3 py-2 text-right font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ready.metrics.slice(-8).reverse().map((m, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className="whitespace-nowrap px-3 py-1.5">{m.date}</td>
                        <td className="px-3 py-1.5 text-muted">{providerNames[m.provider] ?? m.provider}</td>
                        <td className="px-3 py-1.5">{metricLabels[m.metric] ?? m.metric}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {m.value.toLocaleString("en-AU")} <span className="text-faint">{m.unit}</span>
                        </td>
                      </tr>
                    ))}
                    {ready.workouts.slice(-2).map((w, i) => (
                      <tr key={`w${i}`} className="border-t border-line">
                        <td className="whitespace-nowrap px-3 py-1.5">{w.date}</td>
                        <td className="px-3 py-1.5 text-muted">{providerNames[w.provider] ?? w.provider}</td>
                        <td className="px-3 py-1.5">Workout: {w.type}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {Math.round(w.durationMinutes)} <span className="text-faint">min</span>
                        </td>
                      </tr>
                    ))}
                    {ready.weights.slice(-1).map((w, i) => (
                      <tr key={`k${i}`} className="border-t border-line">
                        <td className="whitespace-nowrap px-3 py-1.5">{w.date}</td>
                        <td className="px-3 py-1.5 text-muted">Weight log</td>
                        <td className="px-3 py-1.5">Body weight</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {w.weightKg} <span className="text-faint">kg</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-faint">Weigh-ins join your weight log but never replace one you typed in yourself. Workouts are kept as imported sessions.</p>
            </>
          )}

          <div className="mt-4 flex gap-2">
            <Button variant="primary" onClick={confirm} disabled={total === 0 || (stage.name === "csv" && !stage.mapping.includes("date"))}>
              Confirm import
            </Button>
            <Button variant="ghost" onClick={reset}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
