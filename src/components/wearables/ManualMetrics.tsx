"use client";

import { useState, useTransition } from "react";
import { saveManualMetrics } from "@/app/(app)/devices/actions";
import { Field, btn, inputCls } from "@/components/ui";

/**
 * Hand entry for the wearable metrics of one day.
 * `values` are the current numbers keyed by normalised metric id
 * (sleepMinutes, restingHr, hrv, steps), from any source.
 */
export function ManualMetrics({ date, values }: { date: string; values: Record<string, number> }) {
  const initial = {
    sleepHours: values.sleepMinutes != null ? String(Math.round((values.sleepMinutes / 60) * 100) / 100) : "",
    restingHr: values.restingHr != null ? String(Math.round(values.restingHr)) : "",
    hrv: values.hrv != null ? String(Math.round(values.hrv)) : "",
    steps: values.steps != null ? String(Math.round(values.steps)) : "",
  };
  const [form, setForm] = useState(initial);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const fields = [
    { key: "sleepHours", label: "Sleep (hours)", step: "0.1", placeholder: "7.5" },
    { key: "restingHr", label: "Resting HR (bpm)", step: "1", placeholder: "52" },
    { key: "hrv", label: "HRV (ms)", step: "1", placeholder: "65" },
    { key: "steps", label: "Steps", step: "1", placeholder: "9000" },
  ] as const;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // Only send fields I actually changed, so imported values are not copied into manual rows.
    const payload: Record<string, number | null> = {};
    for (const f of fields) {
      if (form[f.key] === initial[f.key]) continue;
      payload[f.key] = form[f.key].trim() === "" ? null : Number(form[f.key]);
    }
    start(async () => {
      if (Object.keys(payload).length) await saveManualMetrics(date, payload);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    });
  };

  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {fields.map((f) => (
          <Field key={f.key} label={f.label}>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step={f.step}
              placeholder={f.placeholder}
              value={form[f.key]}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              className={inputCls}
            />
          </Field>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button type="submit" disabled={pending} className={btn({ variant: "soft", size: "sm" })}>
          {pending ? "Saving…" : "Save"}
        </button>
        <span className="text-xs text-faint" aria-live="polite">
          {saved ? "Saved" : "What you type here takes priority over imported values."}
        </span>
      </div>
    </form>
  );
}
