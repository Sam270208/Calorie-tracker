"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Calculator, Check, ChevronDown, Link2, Minus, Pencil, Plus, Repeat, Timer, Trash2 } from "lucide-react";
import { Sheet } from "@/components/client";
import { Badge, Button, cx, inputCls } from "@/components/ui";
import { ExercisePicker, type LibraryExercise } from "@/components/workouts/ExercisePicker";
import { SET_TYPES, SET_TYPE_LABEL, plateLoad, warmupSets } from "@/lib/training";
import {
  addSessionExercise,
  deleteSet,
  finishSession,
  logSet,
  removeSessionExercise,
  swapSessionExercise,
  updateSession,
  updateSessionExercise,
  updateSet,
} from "../actions";
import type { LogRow, LoggerExercise } from "../data";

type Draft = { weight: string; reps: string; rir: string; setType: string; side: string };

const isWork = (s: { setType: string }) => s.setType !== "warmup";
const workSetsDone = (ex: LoggerExercise) => new Set(ex.logs.filter(isWork).map((s) => s.setNumber)).size;

function nextSetNumber(all: LogRow[], side: string, setType = "normal"): number {
  // Warm-ups are numbered on their own so working sets always start at 1.
  const logs = all.filter((s) => (s.setType === "warmup") === (setType === "warmup"));
  if (side === "right") {
    // Pair the right side with the earliest left-side set that has no partner yet.
    const lefts = logs.filter((s) => s.side === "left").map((s) => s.setNumber);
    const open = lefts.filter((n) => !logs.some((s) => s.side === "right" && s.setNumber === n)).sort((a, b) => a - b)[0];
    if (open) return open;
  }
  return Math.max(0, ...logs.map((s) => s.setNumber)) + 1;
}

function initialDraft(ex: LoggerExercise): Draft {
  const prev = ex.logs[ex.logs.length - 1];
  const lastWork = ex.last.find((s) => s.setType === "normal" || s.setType === "failure");
  const side = ex.unilateral ? (prev?.side === "left" ? "right" : "left") : "both";
  return {
    weight: String(prev?.weightKg ?? ex.targetWeightKg ?? lastWork?.weightKg ?? ""),
    reps: String(prev?.reps ?? lastWork?.reps ?? ""),
    rir: "",
    setType: prev && prev.setType !== "warmup" ? prev.setType : "normal",
    side,
  };
}

const byOrder = (a: LogRow, b: LogRow) => Number(isWork(a)) - Number(isWork(b)) || a.setNumber - b.setNumber || a.id - b.id;

const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, "0")}`;

const SIDE_LABEL: Record<string, string> = { both: "Both", left: "Left", right: "Right" };

function setSummary(s: { weightKg: number; reps: number }) {
  return `${s.weightKg} × ${s.reps}`;
}

export function Logger({
  session,
  initial,
  library,
  gymEquipment,
  settings,
}: {
  session: { id: number; name: string; notes: string; startedAt: string; finished: boolean; isDeload: boolean };
  initial: LoggerExercise[];
  library: LibraryExercise[];
  gymEquipment: string[] | null;
  settings: { barWeightKg: number; plates: number[]; restSeconds: number };
}) {
  const [exercises, setExercises] = useState(initial);
  const [activeId, setActiveId] = useState<number | null>(() => (initial.find((e) => workSetsDone(e) < e.sets) ?? initial[0])?.id ?? null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() => Object.fromEntries(initial.map((e) => [e.id, initialDraft(e)])));
  const [editing, setEditing] = useState<{ id: number; exId: number; draft: Draft } | null>(null);
  const [picker, setPicker] = useState<{ swapId: number | null } | null>(null);
  const [tools, setTools] = useState<number | null>(null); // SessionExercise id for the plates / warm-up sheet
  const [pending, start] = useTransition();
  const [finishing, startFinish] = useTransition();
  const [error, setError] = useState("");

  // Rest timer runs off an end timestamp so it stays right when the phone sleeps.
  const [rest, setRest] = useState<{ endsAt: number; total: number } | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const restRef = useRef(rest);
  useEffect(() => {
    restRef.current = rest;
  }, [rest]);
  useEffect(() => {
    const tick = () => {
      setElapsed(Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 60000));
      const r = restRef.current;
      if (!r) return;
      const left = Math.ceil((r.endsAt - Date.now()) / 1000);
      setRemaining(left);
      if (left <= 0) {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([200, 100, 200]);
        setRest(null);
      }
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [session.startedAt]);

  const startRest = useCallback((seconds: number) => {
    if (seconds <= 0) return;
    setRemaining(seconds);
    setRest({ endsAt: Date.now() + seconds * 1000, total: seconds });
  }, []);

  const patchExercise = (id: number, fn: (e: LoggerExercise) => LoggerExercise) => setExercises((list) => list.map((e) => (e.id === id ? fn(e) : e)));
  const setDraft = (id: number, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  const parse = (d: Draft, logs: LogRow[], setNumber?: number) => {
    const weightKg = d.weight.trim() === "" ? 0 : Number(d.weight.replace(",", "."));
    const reps = Number(d.reps);
    if (!Number.isFinite(weightKg) || weightKg < 0 || d.reps.trim() === "" || !Number.isInteger(reps) || reps < 0) return null;
    const rir = d.rir.trim() === "" ? null : Number(d.rir);
    return { setNumber: setNumber ?? nextSetNumber(logs, d.side, d.setType), weightKg, reps, rir: d.setType === "failure" ? 0 : rir, setType: d.setType, side: d.side };
  };

  const submitSet = (ex: LoggerExercise, override?: Partial<Draft>) => {
    const d = { ...drafts[ex.id], ...override };
    const input = parse(d, ex.logs);
    if (!input) {
      setError("Enter the reps you did (weight can be 0 for bodyweight).");
      return;
    }
    setError("");
    start(async () => {
      try {
        const saved = await logSet(ex.id, input);
        const logs = [...ex.logs, saved].sort(byOrder);
        patchExercise(ex.id, (e) => ({ ...e, logs }));
        if (override) return; // warm-up logged from the sheet: no timer, draft untouched
        const nextSide = ex.unilateral ? (d.side === "left" ? "right" : d.side === "right" ? "left" : "both") : "both";
        setDraft(ex.id, { side: nextSide, rir: "" });

        // Supersets: move straight to the partner, rest only after the last one in the group.
        const group = ex.supersetGroup != null ? exercises.filter((e) => e.supersetGroup === ex.supersetGroup) : [ex];
        const pos = group.findIndex((e) => e.id === ex.id);
        const midSide = ex.unilateral && d.side === "left";
        if (midSide) return;
        if (group.length > 1 && pos < group.length - 1) {
          setActiveId(group[pos + 1].id);
          return;
        }
        if (input.setType !== "warmup") startRest(ex.restSeconds);
        const doneNow = new Set(logs.filter(isWork).map((s) => s.setNumber)).size;
        if (group.length > 1) {
          if (doneNow < ex.sets) setActiveId(group[0].id);
        }
      } catch {
        setError("That set did not save. Check your connection and try again.");
      }
    });
  };

  const saveEdit = () => {
    if (!editing) return;
    const ex = exercises.find((e) => e.id === editing.exId);
    const current = ex?.logs.find((s) => s.id === editing.id);
    if (!ex || !current) return;
    const input = parse(editing.draft, ex.logs, current.setNumber);
    if (!input) return;
    start(async () => {
      const saved = await updateSet(editing.id, input);
      patchExercise(ex.id, (e) => ({ ...e, logs: e.logs.map((s) => (s.id === saved.id ? saved : s)) }));
      setEditing(null);
    });
  };

  const removeSet = (exId: number, id: number) =>
    start(async () => {
      await deleteSet(id);
      patchExercise(exId, (e) => ({ ...e, logs: e.logs.filter((s) => s.id !== id) }));
      setEditing(null);
    });

  const changeRest = (ex: LoggerExercise, delta: number) => {
    const restSeconds = Math.max(0, Math.min(900, ex.restSeconds + delta));
    patchExercise(ex.id, (e) => ({ ...e, restSeconds }));
    start(() => updateSessionExercise(ex.id, { restSeconds }));
  };

  const onPick = (picked: LibraryExercise) => {
    const swapId = picker?.swapId ?? null;
    start(async () => {
      const fresh = swapId ? await swapSessionExercise(swapId, picked.id) : await addSessionExercise(session.id, picked.id);
      if (!fresh) return;
      setExercises((list) => (swapId ? list.map((e) => (e.id === swapId ? fresh : e)) : [...list, fresh]));
      setDrafts((d) => ({ ...d, [fresh.id]: initialDraft(fresh) }));
      setActiveId(fresh.id);
    });
  };

  const removeExercise = (ex: LoggerExercise) => {
    if (ex.logs.length > 0 && !window.confirm(`Remove ${ex.name} and its ${ex.logs.length} logged sets from this workout?`)) return;
    start(async () => {
      await removeSessionExercise(ex.id);
      setExercises((list) => list.filter((e) => e.id !== ex.id));
    });
  };

  const toolsEx = exercises.find((e) => e.id === tools);
  const totalSets = exercises.reduce((n, e) => n + e.logs.filter(isWork).length, 0);

  return (
    <div className={cx("space-y-3", rest ? "pb-40" : "pb-24")}>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        {session.isDeload && <Badge tone="cool">Deload week: lighter on purpose</Badge>}
        {!session.finished && elapsed != null && (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Timer size={15} aria-hidden /> {elapsed} min
          </span>
        )}
        <span>
          {totalSets} {totalSets === 1 ? "set" : "sets"} logged
        </span>
      </div>

      {exercises.length === 0 && <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">Add your first exercise to start logging.</p>}

      {exercises.map((ex, index) => {
        const open = ex.id === activeId;
        const done = workSetsDone(ex);
        const d = drafts[ex.id] ?? initialDraft(ex);
        const next = exercises[index + 1];
        return (
          <section key={ex.id} className={cx("card overflow-hidden", open && "border-accent/30")} aria-label={ex.name}>
            <button type="button" onClick={() => setActiveId(open ? null : ex.id)} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left">
              <span
                className={cx(
                  "grid h-9 w-9 shrink-0 place-items-center rounded-full border text-sm font-semibold tabular-nums",
                  done >= ex.sets ? "border-accent/60 bg-accent/20 text-accent-soft" : "border-white/20 text-muted",
                )}
              >
                {done >= ex.sets ? <Check size={16} aria-label="Done" /> : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{ex.name}</span>
                <span className="block truncate text-xs text-muted">
                  {ex.sets} × {ex.repMin === ex.repMax ? ex.repMin : `${ex.repMin}-${ex.repMax}`} · RIR {ex.targetRir}
                  {ex.targetWeightKg != null ? ` · ${ex.targetWeightKg} kg` : ""} · {done}/{ex.sets} done
                </span>
              </span>
              {ex.supersetGroup != null && (
                <Badge tone="cool">
                  <Link2 size={12} className="mr-1" aria-hidden /> Superset {ex.supersetGroup}
                </Badge>
              )}
              <ChevronDown size={18} className={cx("shrink-0 text-muted transition", open && "rotate-180")} aria-hidden />
            </button>

            {open && (
              <div className="border-t border-line p-4 pt-3">
                {ex.cues && <p className="mb-2 text-xs text-faint">Cue: {ex.cues}</p>}
                {ex.last.length > 0 && (
                  <p className="mb-3 text-xs text-muted">
                    Last time: <span className="tabular-nums text-fg/80">{ex.last.slice(0, 6).map(setSummary).join(", ")}</span>
                  </p>
                )}

                {/* Logged sets */}
                {ex.logs.length > 0 && (
                  <ul className="mb-3 space-y-1.5">
                    {ex.logs.map((s) =>
                      editing?.id === s.id ? (
                        <li key={s.id} className="rounded-xl border border-accent/30 bg-white/4 p-2.5">
                          <SetInputs draft={editing.draft} onChange={(patch) => setEditing({ ...editing, draft: { ...editing.draft, ...patch } })} unilateral={ex.unilateral} ex={ex} />
                          <div className="mt-2 flex gap-2">
                            <Button size="sm" variant="primary" onClick={saveEdit} disabled={pending}>
                              Save
                            </Button>
                            <Button size="sm" onClick={() => setEditing(null)}>
                              Cancel
                            </Button>
                            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => removeSet(ex.id, s.id)} disabled={pending}>
                              <Trash2 size={15} aria-hidden /> Delete set
                            </Button>
                          </div>
                        </li>
                      ) : (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({ id: s.id, exId: ex.id, draft: { weight: String(s.weightKg), reps: String(s.reps), rir: s.rir == null ? "" : String(s.rir), setType: s.setType, side: s.side } })
                            }
                            className="flex w-full items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5 text-left transition hover:bg-white/9"
                            aria-label={`Edit set ${s.setNumber}`}
                          >
                            <span className="w-6 text-center text-xs text-faint">{s.setType === "warmup" ? "W" : s.setNumber}</span>
                            <span className="font-semibold tabular-nums">
                              {s.weightKg} kg × {s.reps}
                            </span>
                            {s.rir != null && <span className="text-xs text-muted">RIR {s.rir}</span>}
                            {s.side !== "both" && <Badge>{SIDE_LABEL[s.side]}</Badge>}
                            {s.setType !== "normal" && <Badge tone={s.setType === "warmup" ? "neutral" : "accent"}>{SET_TYPE_LABEL[s.setType]}</Badge>}
                            <Pencil size={14} className="ml-auto text-faint" aria-hidden />
                          </button>
                        </li>
                      ),
                    )}
                  </ul>
                )}

                {/* Entry row */}
                <SetInputs draft={d} onChange={(patch) => setDraft(ex.id, patch)} unilateral={ex.unilateral} ex={ex} />
                <Button variant="primary" size="lg" className="mt-3 w-full" disabled={pending} onClick={() => submitSet(ex)}>
                  <Check size={18} aria-hidden /> Log set {d.setType === "warmup" ? "(warm-up)" : nextSetNumber(ex.logs, d.side, d.setType)}
                  {ex.unilateral && d.side !== "both" ? ` · ${SIDE_LABEL[d.side]}` : ""}
                </Button>

                {done >= ex.sets && next && (
                  <Button className="mt-2 w-full" onClick={() => setActiveId(next.id)}>
                    Next: {next.name}
                  </Button>
                )}

                {/* Tools */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => setTools(ex.id)}>
                    <Calculator size={15} aria-hidden /> Plates &amp; warm-up
                  </Button>
                  <div className="inline-flex items-center rounded-xl border border-line bg-white/5 text-sm">
                    <button type="button" aria-label="Less rest" onClick={() => changeRest(ex, -15)} className="p-2 text-muted hover:text-fg">
                      <Minus size={15} />
                    </button>
                    <button type="button" onClick={() => startRest(ex.restSeconds)} className="px-1 tabular-nums" title="Start rest timer">
                      Rest {fmtClock(ex.restSeconds)}
                    </button>
                    <button type="button" aria-label="More rest" onClick={() => changeRest(ex, 15)} className="p-2 text-muted hover:text-fg">
                      <Plus size={15} />
                    </button>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setPicker({ swapId: ex.id })}>
                    <Repeat size={15} aria-hidden /> Swap
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => removeExercise(ex)}>
                    <Trash2 size={15} aria-hidden /> Remove
                  </Button>
                </div>

                <textarea
                  defaultValue={ex.notes}
                  onBlur={(e) => {
                    const notes = e.target.value;
                    if (notes === ex.notes) return;
                    patchExercise(ex.id, (x) => ({ ...x, notes }));
                    start(() => updateSessionExercise(ex.id, { notes }));
                  }}
                  rows={1}
                  placeholder="Notes for this exercise"
                  aria-label={`Notes for ${ex.name}`}
                  className={cx(inputCls, "mt-3 text-sm")}
                />
              </div>
            )}
          </section>
        );
      })}

      {error && (
        <p role="alert" className="text-sm text-accent-soft">
          {error}
        </p>
      )}

      <Button onClick={() => setPicker({ swapId: null })}>
        <Plus size={16} aria-hidden /> Add exercise
      </Button>

      <textarea
        defaultValue={session.notes}
        onBlur={(e) => start(() => updateSession(session.id, { notes: e.target.value }))}
        rows={2}
        placeholder="Workout notes (how it felt, sleep, anything worth remembering)"
        aria-label="Workout notes"
        className={inputCls}
      />

      {/* Bottom bar: rest timer + finish */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink/85 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:left-auto lg:right-6 lg:bottom-6 lg:w-[26rem] lg:rounded-2xl lg:border">
        {rest && (
          <div className="mb-2.5" role="timer" aria-label="Rest timer">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-wider text-faint">Rest</span>
              <span className="text-2xl font-semibold tabular-nums">{fmtClock(Math.max(0, remaining))}</span>
              <div className="ml-auto flex gap-1.5">
                <Button size="sm" onClick={() => setRest((r) => r && { ...r, endsAt: r.endsAt - 15000 })}>
                  -15s
                </Button>
                <Button size="sm" onClick={() => setRest((r) => r && { endsAt: r.endsAt + 15000, total: r.total + 15 })}>
                  +15s
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setRest(null)}>
                  Skip
                </Button>
              </div>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-linear" style={{ width: `${Math.max(0, Math.min(100, (remaining / rest.total) * 100))}%` }} />
            </div>
          </div>
        )}
        <Button variant={rest ? "soft" : "primary"} size="lg" className="w-full" disabled={finishing} onClick={() => startFinish(() => finishSession(session.id))}>
          {finishing ? "Saving…" : session.finished ? "Done editing" : "Finish workout"}
        </Button>
      </div>

      <ExercisePicker
        open={picker != null}
        onClose={() => setPicker(null)}
        onPick={onPick}
        library={library}
        allowedEquipment={gymEquipment}
        title={picker?.swapId ? "Swap exercise (this workout only)" : "Add exercise"}
        preferPattern={picker?.swapId ? exercises.find((e) => e.id === picker.swapId)?.pattern : undefined}
      />

      {toolsEx && (
        <ToolsSheet
          key={toolsEx.id}
          ex={toolsEx}
          startWeight={drafts[toolsEx.id]?.weight ?? ""}
          settings={settings}
          onClose={() => setTools(null)}
          onLogWarmup={(w, r) => submitSet(toolsEx, { weight: String(w), reps: String(r), rir: "", setType: "warmup", side: "both" })}
          onUse={(w) => {
            setDraft(toolsEx.id, { weight: String(w) });
            setTools(null);
          }}
          pending={pending}
        />
      )}
    </div>
  );
}

function SetInputs({ draft, onChange, unilateral, ex }: { draft: Draft; onChange: (patch: Partial<Draft>) => void; unilateral: boolean; ex: LoggerExercise }) {
  const cell = cx(inputCls, "px-2 py-3 text-center text-lg font-semibold tabular-nums");
  const bump = (delta: number) => {
    const w = Number(draft.weight) || 0;
    onChange({ weight: String(Math.max(0, Math.round((w + delta) * 100) / 100)) });
  };
  return (
    <div>
      <div className="grid grid-cols-[1.4fr_1fr_0.8fr] gap-2">
        <label>
          <span className="mb-0.5 block text-[11px] text-faint">Weight (kg)</span>
          <span className="flex items-center gap-1">
            <button type="button" aria-label="Decrease weight" onClick={() => bump(-2.5)} className="rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-fg">
              <Minus size={16} />
            </button>
            <input inputMode="decimal" value={draft.weight} onChange={(e) => onChange({ weight: e.target.value })} placeholder="0" className={cell} aria-label="Weight in kg" />
            <button type="button" aria-label="Increase weight" onClick={() => bump(2.5)} className="rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-fg">
              <Plus size={16} />
            </button>
          </span>
        </label>
        <label>
          <span className="mb-0.5 block text-[11px] text-faint">Reps</span>
          <input inputMode="numeric" value={draft.reps} onChange={(e) => onChange({ reps: e.target.value })} placeholder={ex.repMin === ex.repMax ? String(ex.repMin) : `${ex.repMin}-${ex.repMax}`} className={cell} aria-label="Reps" />
        </label>
        <label>
          <span className="mb-0.5 block text-[11px] text-faint">RIR</span>
          <input inputMode="numeric" value={draft.rir} onChange={(e) => onChange({ rir: e.target.value })} placeholder="opt." className={cell} aria-label="Reps in reserve (optional)" />
        </label>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select value={draft.setType} onChange={(e) => onChange({ setType: e.target.value })} aria-label="Set type" className={cx(inputCls, "w-auto py-2 text-sm")}>
          {SET_TYPES.map((t) => (
            <option key={t} value={t}>
              {SET_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        {unilateral && (
          <div role="radiogroup" aria-label="Side" className="inline-flex rounded-xl border border-line bg-white/5 p-0.5">
            {(["left", "right", "both"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={draft.side === s}
                onClick={() => onChange({ side: s })}
                className={cx("rounded-[10px] px-3 py-1.5 text-sm transition", draft.side === s ? "bg-white/14 text-fg" : "text-muted hover:text-fg")}
              >
                {SIDE_LABEL[s]}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ToolsSheet({
  ex,
  startWeight,
  settings,
  onClose,
  onLogWarmup,
  onUse,
  pending,
}: {
  ex: LoggerExercise;
  startWeight: string;
  settings: { barWeightKg: number; plates: number[] };
  onClose: () => void;
  onLogWarmup: (weightKg: number, reps: number) => void;
  onUse: (weightKg: number) => void;
  pending: boolean;
}) {
  const [weight, setWeight] = useState(startWeight || String(ex.targetWeightKg ?? ""));
  const [bar, setBar] = useState(String(settings.barWeightKg));
  const target = Number(weight) || 0;
  const barKg = Number(bar) || 0;
  const load = plateLoad(target, barKg, settings.plates);
  const warmups = warmupSets(target, barKg);
  const cell = cx(inputCls, "text-center text-lg font-semibold tabular-nums");
  return (
    <Sheet open onClose={onClose} title={`Plates & warm-up · ${ex.name}`}>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="mb-1 block text-xs text-muted">Target weight (kg)</span>
          <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} className={cell} />
        </label>
        <label>
          <span className="mb-1 block text-xs text-muted">Bar (kg)</span>
          <input inputMode="decimal" value={bar} onChange={(e) => setBar(e.target.value)} className={cell} />
        </label>
      </div>

      <h3 className="mb-2 mt-5 text-sm font-medium text-muted">Load per side</h3>
      {target <= barKg ? (
        <p className="text-sm text-muted">{target > 0 ? "Just the bar (or lighter)." : "Enter a target weight."}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {load.perSide.map((p, i) => (
              <span key={i} className="grid h-12 min-w-12 place-items-center rounded-xl border border-accent/30 bg-accent/15 px-2 font-semibold tabular-nums text-accent-soft">
                {p}
              </span>
            ))}
            {load.perSide.length === 0 && <span className="text-sm text-muted">No plates fit.</span>}
          </div>
          <p className="mt-2 text-sm text-muted">
            Loads to <span className="tabular-nums text-fg">{load.totalKg} kg</span>
            {load.shortKg > 0 ? `, ${load.shortKg} kg under target with your plates.` : "."}
          </p>
          {load.shortKg > 0 && (
            <Button size="sm" className="mt-2" onClick={() => onUse(load.totalKg)}>
              Use {load.totalKg} kg
            </Button>
          )}
        </>
      )}

      <h3 className="mb-2 mt-5 text-sm font-medium text-muted">Suggested warm-up</h3>
      {warmups.length === 0 ? (
        <p className="text-sm text-muted">No ramp-up needed at this weight.</p>
      ) : (
        <ul className="space-y-1.5">
          {warmups.map((w, i) => {
            const logged = ex.logs.some((s) => s.setType === "warmup" && s.weightKg === w.weightKg);
            return (
              <li key={i} className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2">
                <span className="tabular-nums">
                  <span className="font-semibold">{w.weightKg} kg</span> × {w.reps}
                  <span className="ml-2 text-xs text-faint">{plateLoad(w.weightKg, barKg, settings.plates).perSide.join(" + ") || "bar only"}</span>
                </span>
                <Button size="sm" disabled={pending || logged} onClick={() => onLogWarmup(w.weightKg, w.reps)}>
                  {logged ? "Logged" : "Log"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-xs text-faint">Plates and bar weight come from Settings. Pairs of each plate are assumed.</p>
    </Sheet>
  );
}
