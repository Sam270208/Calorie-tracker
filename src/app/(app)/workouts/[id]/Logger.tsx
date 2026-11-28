"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Calculator, Check, ChevronDown, Link2, Minus, Pencil, Plus, Repeat, Timer, Trash2 } from "lucide-react";
import { Segmented, Sheet } from "@/components/client";
import { Badge, Button, Select, cx, inputCls } from "@/components/ui";
import { miniLabel } from "@/components/workouts/bits";
import { ExercisePicker, type LibraryExercise } from "@/components/workouts/ExercisePicker";
import { SET_TYPES, SET_TYPE_LABEL, plateLoad, warmupSets } from "@/lib/training";
import { addSessionExercise, deleteSet, finishSession, logSet, removeSessionExercise, swapSessionExercise, updateSession, updateSessionExercise, updateSet } from "../actions";
import type { LogRow, LoggerExercise } from "../data";

type Draft = {
  weight: string;
  reps: string;
  rir: string;
  setType: string;
  side: string;
};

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

const SIDE_LABEL: Record<string, string> = {
  both: "Both",
  left: "Left",
  right: "Right",
};

function setSummary(s: { weightKg: number; reps: number }) {
  return `${s.weightKg} × ${s.reps}`;
}

export function Logger({
  session,
  initial,
  library,
  gymEquipment,
  settings,
  statusAction,
}: {
  session: {
    id: number;
    name: string;
    notes: string;
    startedAt: string;
    finished: boolean;
    isDeload: boolean;
  };
  initial: LoggerExercise[];
  library: LibraryExercise[];
  gymEquipment: string[] | null;
  settings: { barWeightKg: number; plates: number[]; restSeconds: number };
  statusAction?: React.ReactNode; // e.g. the discard button, shown at the end of the status row
}) {
  const [exercises, setExercises] = useState(initial);
  const [activeId, setActiveId] = useState<number | null>(() => (initial.find((e) => workSetsDone(e) < e.sets) ?? initial[0])?.id ?? null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() => Object.fromEntries(initial.map((e) => [e.id, initialDraft(e)])));
  const [editing, setEditing] = useState<{
    id: number;
    exId: number;
    draft: Draft;
  } | null>(null);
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
    return {
      setNumber: setNumber ?? nextSetNumber(logs, d.side, d.setType),
      weightKg,
      reps,
      rir: d.setType === "failure" ? 0 : rir,
      setType: d.setType,
      side: d.side,
    };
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
      patchExercise(ex.id, (e) => ({
        ...e,
        logs: e.logs.map((s) => (s.id === saved.id ? saved : s)),
      }));
      setEditing(null);
    });
  };

  const removeSet = (exId: number, id: number) =>
    start(async () => {
      await deleteSet(id);
      patchExercise(exId, (e) => ({
        ...e,
        logs: e.logs.filter((s) => s.id !== id),
      }));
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
  const allDone = exercises.length > 0 && exercises.every((e) => workSetsDone(e) >= e.sets);

  return (
    <div className={cx("space-y-3 sm:space-y-4 lg:pb-24", rest ? "pb-24" : "pb-4")}>
      {/* Session status */}
      <div className="flex flex-wrap items-center gap-2">
        {!session.finished && elapsed != null && (
          <span className="num inline-flex h-8 items-center gap-1.5 rounded-full bg-raised px-3 text-[13px] font-medium text-muted">
            <Timer size={14} aria-hidden /> {elapsed} min
          </span>
        )}
        <span className="num inline-flex h-8 items-center rounded-full bg-raised px-3 text-[13px] font-medium text-muted">
          {totalSets} {totalSets === 1 ? "set" : "sets"} logged
        </span>
        {session.isDeload && <Badge tone="cool">Deload week, lighter on purpose</Badge>}
        {statusAction && <div className="ml-auto">{statusAction}</div>}
      </div>

      {exercises.length === 0 && (
        <div className="card px-6 py-12 text-center">
          <p className="text-[17px] font-semibold">No exercises yet</p>
          <p className="mt-1.5 text-[15px] text-muted">Add your first exercise to start logging.</p>
        </div>
      )}

      {exercises.map((ex, index) => {
        const open = ex.id === activeId;
        const done = workSetsDone(ex);
        const complete = done >= ex.sets;
        const d = drafts[ex.id] ?? initialDraft(ex);
        const next = exercises[index + 1];
        return (
          <section key={ex.id} className="card overflow-hidden" aria-label={ex.name}>
            <button type="button" onClick={() => setActiveId(open ? null : ex.id)} aria-expanded={open} className="flex min-h-[68px] w-full items-center gap-3 py-3 pl-4 pr-3 text-left sm:pl-5">
              <span
                className={cx(
                  "num grid h-9 w-9 shrink-0 place-items-center rounded-full text-[14px] font-semibold",
                  complete ? "bg-accent text-[#1c1100]" : open ? "bg-accent/18 text-accent-soft" : "bg-white/8 text-muted",
                )}
              >
                {complete ? <Check size={16} strokeWidth={3} aria-label="Done" /> : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[17px] font-semibold tracking-[-0.01em]">{ex.name}</span>
                  {ex.supersetGroup != null && (
                    <span className="num inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-protein/12 px-2 text-[11px] font-semibold text-protein" title={`Superset ${ex.supersetGroup}`}>
                      <Link2 size={11} aria-hidden /> {ex.supersetGroup}
                      <span className="sr-only">Superset {ex.supersetGroup}</span>
                    </span>
                  )}
                </span>
                <span className="num mt-0.5 block truncate text-[13px] text-muted">
                  {ex.sets} × {ex.repMin === ex.repMax ? ex.repMin : `${ex.repMin}-${ex.repMax}`} · RIR {ex.targetRir}
                  {ex.targetWeightKg != null ? ` · ${ex.targetWeightKg} kg` : ""}
                </span>
              </span>
              <span className="num shrink-0 text-[13px] font-medium text-faint">
                {done}/{ex.sets}
              </span>
              <ChevronDown size={18} className={cx("shrink-0 text-faint transition-transform duration-200", open && "rotate-180")} aria-hidden />
            </button>

            {open && (
              <div className="border-t border-line px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5">
                {(ex.last.length > 0 || ex.cues) && (
                  <div className="mb-3.5 space-y-1 text-[13px]">
                    {ex.last.length > 0 && (
                      <p className="text-muted">
                        Last time <span className="num ml-1 text-fg">{ex.last.slice(0, 6).map(setSummary).join("  ·  ")}</span>
                      </p>
                    )}
                    {ex.cues && <p className="text-faint">{ex.cues}</p>}
                  </div>
                )}

                <div className="sm:max-w-xl">
                  {/* Logged sets */}
                  {ex.logs.length > 0 && (
                    <ul className="mb-4 overflow-hidden rounded-2xl bg-raised">
                      {ex.logs.map((s, i) =>
                        editing?.id === s.id ? (
                          <li key={s.id} className={cx("bg-white/4 p-3", i > 0 && "border-t border-line")}>
                            <SetInputs
                              draft={editing.draft}
                              onChange={(patch) =>
                                setEditing({
                                  ...editing,
                                  draft: { ...editing.draft, ...patch },
                                })
                              }
                              unilateral={ex.unilateral}
                              ex={ex}
                            />
                            <div className="mt-3 flex gap-2">
                              <Button size="sm" variant="primary" onClick={saveEdit} disabled={pending}>
                                Save
                              </Button>
                              <Button size="sm" className="!bg-white/8 hover:!bg-white/12" onClick={() => setEditing(null)}>
                                Cancel
                              </Button>
                              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => removeSet(ex.id, s.id)} disabled={pending}>
                                <Trash2 size={15} aria-hidden /> Delete
                              </Button>
                            </div>
                          </li>
                        ) : (
                          <li key={s.id}>
                            <button
                              type="button"
                              onClick={() =>
                                setEditing({
                                  id: s.id,
                                  exId: ex.id,
                                  draft: {
                                    weight: String(s.weightKg),
                                    reps: String(s.reps),
                                    rir: s.rir == null ? "" : String(s.rir),
                                    setType: s.setType,
                                    side: s.side,
                                  },
                                })
                              }
                              className="flex min-h-12 w-full items-center gap-2.5 pl-3.5 pr-3.5 text-left transition hover:bg-white/5"
                              aria-label={`Edit set ${s.setNumber}`}
                            >
                              <span className={cx("flex flex-1 items-center gap-2.5 self-stretch py-2", i > 0 && "border-t border-line")}>
                                <span className="num w-5 text-center text-[13px] font-medium text-faint">{s.setType === "warmup" ? "W" : s.setNumber}</span>
                                <span className={cx("num text-[17px] font-semibold", s.setType === "warmup" && "text-muted")}>
                                  {s.weightKg}
                                  <span className="font-sans text-[12px] font-medium text-muted"> kg</span> × {s.reps}
                                </span>
                                {s.rir != null && <span className="num text-[12px] text-faint">RIR {s.rir}</span>}
                                {s.side !== "both" && <span className="text-[12px] font-medium text-muted">{SIDE_LABEL[s.side]}</span>}
                                {s.setType !== "normal" && s.setType !== "warmup" && <span className="text-[12px] font-medium text-accent-soft">{SET_TYPE_LABEL[s.setType]}</span>}
                                <Pencil size={14} className="ml-auto shrink-0 text-faint" aria-hidden />
                              </span>
                            </button>
                          </li>
                        ),
                      )}
                    </ul>
                  )}

                  {/* Entry */}
                  <SetInputs draft={d} onChange={(patch) => setDraft(ex.id, patch)} unilateral={ex.unilateral} ex={ex} />
                  <Button variant="primary" size="lg" className="mt-4 w-full" disabled={pending} onClick={() => submitSet(ex)}>
                    <Check size={19} strokeWidth={2.8} aria-hidden /> Log set {d.setType === "warmup" ? "(warm-up)" : nextSetNumber(ex.logs, d.side, d.setType)}
                    {ex.unilateral && d.side !== "both" ? ` · ${SIDE_LABEL[d.side]}` : ""}
                  </Button>

                  {complete && next && (
                    <Button className="mt-2 w-full" onClick={() => setActiveId(next.id)}>
                      <span className="truncate">Next: {next.name}</span>
                    </Button>
                  )}
                </div>

                {/* Tools */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <div className="inline-flex h-9 items-center rounded-full bg-raised">
                    <button type="button" aria-label="Less rest" onClick={() => changeRest(ex, -15)} className="grid h-9 w-8 place-items-center rounded-full text-muted hover:text-fg">
                      <Minus size={15} />
                    </button>
                    <button type="button" onClick={() => startRest(ex.restSeconds)} className="num px-0.5 text-[13px] font-semibold" title="Start rest timer">
                      Rest {fmtClock(ex.restSeconds)}
                    </button>
                    <button type="button" aria-label="More rest" onClick={() => changeRest(ex, 15)} className="grid h-9 w-8 place-items-center rounded-full text-muted hover:text-fg">
                      <Plus size={15} />
                    </button>
                  </div>
                  <Button size="sm" onClick={() => setTools(ex.id)}>
                    <Calculator size={15} aria-hidden /> Plates
                  </Button>
                  <Button size="sm" variant="ghost" className="ml-auto !px-2.5" onClick={() => setPicker({ swapId: ex.id })} aria-label={`Swap ${ex.name}`}>
                    <Repeat size={15} aria-hidden /> <span className="max-sm:hidden">Swap</span>
                  </Button>
                  <Button size="sm" variant="ghost" className="!px-2.5" onClick={() => removeExercise(ex)} aria-label={`Remove ${ex.name}`}>
                    <Trash2 size={15} aria-hidden />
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
                  className={cx(inputCls, "mt-3 h-auto min-h-11 py-2.5")}
                />
              </div>
            )}
          </section>
        );
      })}

      {error && (
        <p role="alert" className="rounded-2xl bg-accent/12 px-4 py-3 text-[14px] text-accent-soft">
          {error}
        </p>
      )}

      <Button onClick={() => setPicker({ swapId: null })} className="w-full sm:w-auto">
        <Plus size={17} strokeWidth={2.4} aria-hidden /> Add exercise
      </Button>

      <textarea
        defaultValue={session.notes}
        onBlur={(e) => start(() => updateSession(session.id, { notes: e.target.value }))}
        rows={2}
        placeholder="Workout notes: how it felt, sleep, anything worth remembering"
        aria-label="Workout notes"
        className={cx(inputCls, "h-auto min-h-[5.5rem] !rounded-[22px] !bg-surface px-5 py-4")}
      />

      {/* Bottom bar: rest timer + finish */}
      <div className="glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 rounded-[30px] p-2 lg:inset-x-auto lg:bottom-8 lg:right-8 lg:w-[24rem]">
        {rest && (
          <div className="px-3 pb-3 pt-2" role="timer" aria-label="Rest timer">
            <div className="flex items-center gap-3">
              <div>
                <div className="text-[11px] font-semibold text-faint">Rest</div>
                <div className="num text-[30px] font-semibold leading-none">{fmtClock(Math.max(0, remaining))}</div>
              </div>
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRest((r) => r && { ...r, endsAt: r.endsAt - 15000 })}
                  className="num h-9 rounded-full bg-white/8 px-3 text-[13px] font-semibold hover:bg-white/14"
                >
                  −15
                </button>
                <button
                  type="button"
                  onClick={() => setRest((r) => r && { endsAt: r.endsAt + 15000, total: r.total + 15 })}
                  className="num h-9 rounded-full bg-white/8 px-3 text-[13px] font-semibold hover:bg-white/14"
                >
                  +15
                </button>
                <button type="button" onClick={() => setRest(null)} className="h-9 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-white/8 hover:text-fg">
                  Skip
                </button>
              </div>
            </div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-white/80 transition-[width] duration-500 ease-linear"
                style={{
                  width: `${Math.max(0, Math.min(100, (remaining / rest.total) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}
        <Button
          variant={session.finished || (allDone && !rest) ? "primary" : "soft"}
          size="lg"
          className={cx("w-full", !(session.finished || (allDone && !rest)) && "!bg-white/10 hover:!bg-white/16")}
          disabled={finishing}
          onClick={() => startFinish(() => finishSession(session.id))}
        >
          {finishing ? "Saving…" : session.finished ? "Done editing" : "Finish workout"}
        </Button>
      </div>

      <ExercisePicker
        open={picker != null}
        onClose={() => setPicker(null)}
        onPick={onPick}
        library={library}
        allowedEquipment={gymEquipment}
        title={picker?.swapId ? "Swap for this workout" : "Add exercise"}
        preferPattern={picker?.swapId ? exercises.find((e) => e.id === picker.swapId)?.pattern : undefined}
      />

      {toolsEx && (
        <ToolsSheet
          key={toolsEx.id}
          ex={toolsEx}
          startWeight={drafts[toolsEx.id]?.weight ?? ""}
          settings={settings}
          onClose={() => setTools(null)}
          onLogWarmup={(w, r) =>
            submitSet(toolsEx, {
              weight: String(w),
              reps: String(r),
              rir: "",
              setType: "warmup",
              side: "both",
            })
          }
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

const bigCell =
  "num h-14 w-full min-w-0 rounded-2xl bg-raised text-center text-[22px] font-semibold placeholder:font-medium placeholder:text-faint transition focus:bg-hover focus:outline-none focus:ring-1 focus:ring-accent/70";

function SetInputs({ draft, onChange, unilateral, ex }: { draft: Draft; onChange: (patch: Partial<Draft>) => void; unilateral: boolean; ex: LoggerExercise }) {
  const bump = (delta: number) => {
    const w = Number(draft.weight) || 0;
    onChange({
      weight: String(Math.max(0, Math.round((w + delta) * 100) / 100)),
    });
  };
  return (
    <div>
      <div className="grid grid-cols-[1.55fr_1fr_0.85fr] gap-2">
        <label className="min-w-0">
          <span className={cx(miniLabel, "text-center")}>Weight, kg</span>
          <span className="flex h-14 items-center rounded-2xl bg-raised transition focus-within:bg-hover focus-within:ring-1 focus-within:ring-accent/70">
            <button
              type="button"
              aria-label="Decrease weight by 2.5 kg"
              onClick={() => bump(-2.5)}
              className="grid h-14 w-10 shrink-0 place-items-center rounded-l-2xl text-muted hover:text-fg active:bg-white/8"
            >
              <Minus size={17} />
            </button>
            <input
              inputMode="decimal"
              value={draft.weight}
              onChange={(e) => onChange({ weight: e.target.value })}
              placeholder="0"
              className="num h-full w-full min-w-0 bg-transparent text-center text-[22px] font-semibold placeholder:font-medium placeholder:text-faint focus:outline-none"
              aria-label="Weight in kg"
            />
            <button
              type="button"
              aria-label="Increase weight by 2.5 kg"
              onClick={() => bump(2.5)}
              className="grid h-14 w-10 shrink-0 place-items-center rounded-r-2xl text-muted hover:text-fg active:bg-white/8"
            >
              <Plus size={17} />
            </button>
          </span>
        </label>
        <label className="min-w-0">
          <span className={cx(miniLabel, "text-center")}>Reps</span>
          <input
            inputMode="numeric"
            value={draft.reps}
            onChange={(e) => onChange({ reps: e.target.value })}
            placeholder={ex.repMin === ex.repMax ? String(ex.repMin) : `${ex.repMin}-${ex.repMax}`}
            className={bigCell}
            aria-label="Reps"
          />
        </label>
        <label className="min-w-0">
          <span className={cx(miniLabel, "text-center")}>RIR</span>
          <input inputMode="numeric" value={draft.rir} onChange={(e) => onChange({ rir: e.target.value })} placeholder="–" className={bigCell} aria-label="Reps in reserve (optional)" />
        </label>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select value={draft.setType} onChange={(e) => onChange({ setType: e.target.value })} aria-label="Set type" className="!h-10 !w-auto !rounded-full !pl-4 text-[14px] font-medium">
          {SET_TYPES.map((t) => (
            <option key={t} value={t}>
              {SET_TYPE_LABEL[t]}
            </option>
          ))}
        </Select>
        {unilateral && (
          <Segmented
            label="Side"
            value={draft.side as "left" | "right" | "both"}
            onChange={(side) => onChange({ side })}
            options={(["left", "right", "both"] as const).map((s) => ({
              value: s,
              label: SIDE_LABEL[s],
            }))}
          />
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
  return (
    <Sheet open onClose={onClose} title="Plates and warm-up">
      <p className="-mt-3 mb-4 truncate text-[14px] text-muted">{ex.name}</p>
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className={miniLabel}>Target, kg</span>
          <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} className={bigCell} />
        </label>
        <label>
          <span className={miniLabel}>Bar, kg</span>
          <input inputMode="decimal" value={bar} onChange={(e) => setBar(e.target.value)} className={bigCell} />
        </label>
      </div>

      <h3 className="mb-2.5 mt-6 text-[13px] font-semibold text-muted">Each side</h3>
      {target <= barKg ? (
        <p className="text-[15px] text-muted">{target > 0 ? "Just the bar, or lighter." : "Enter a target weight."}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {load.perSide.map((p, i) => (
              <span key={i} className="num grid h-12 min-w-12 place-items-center rounded-xl bg-accent/16 px-2.5 text-[17px] font-semibold text-accent-soft">
                {p}
              </span>
            ))}
            {load.perSide.length === 0 && <span className="text-[15px] text-muted">No plates fit.</span>}
          </div>
          <p className="mt-2.5 text-[14px] text-muted">
            Loads to <span className="num font-semibold text-fg">{load.totalKg} kg</span>
            {load.shortKg > 0 ? `, ${load.shortKg} kg under target with your plates.` : "."}
          </p>
          {load.shortKg > 0 && (
            <Button size="sm" className="mt-3" onClick={() => onUse(load.totalKg)}>
              Use {load.totalKg} kg
            </Button>
          )}
        </>
      )}

      <h3 className="mb-2.5 mt-6 text-[13px] font-semibold text-muted">Suggested warm-up</h3>
      {warmups.length === 0 ? (
        <p className="text-[15px] text-muted">No ramp-up needed at this weight.</p>
      ) : (
        <ul className="overflow-hidden rounded-2xl bg-raised">
          {warmups.map((w, i) => {
            const logged = ex.logs.some((s) => s.setType === "warmup" && s.weightKg === w.weightKg);
            return (
              <li key={i} className={cx("flex min-h-[56px] items-center justify-between gap-3 py-2 pl-4 pr-2.5", i > 0 && "border-t border-line")}>
                <span className="min-w-0">
                  <span className="num block text-[17px] font-semibold">
                    {w.weightKg}
                    <span className="font-sans text-[12px] font-medium text-muted"> kg</span> × {w.reps}
                  </span>
                  <span className="num block truncate text-[12px] text-faint">{plateLoad(w.weightKg, barKg, settings.plates).perSide.join(" + ") || "Bar only"}</span>
                </span>
                <Button size="sm" className="!bg-white/8 hover:!bg-white/14" disabled={pending || logged} onClick={() => onLogWarmup(w.weightKg, w.reps)}>
                  {logged ? "Logged" : "Log"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-[12px] text-faint">Plates and bar weight come from Settings. Pairs of each plate are assumed.</p>
    </Sheet>
  );
}
