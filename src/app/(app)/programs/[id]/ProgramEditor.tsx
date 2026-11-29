"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Repeat, Settings2, Trash2 } from "lucide-react";
import { Button, Disclosure, Field, Input, Select, cx } from "@/components/ui";
import { iconBtnCls } from "@/components/workouts/bits";
import { ExercisePicker, type LibraryExercise } from "@/components/workouts/ExercisePicker";
import { PERIODISATIONS } from "@/lib/training";
import { saveProgram, type EditorExercise, type EditorProgram } from "../actions";

type Target = { day: number; index: number | null }; // index null = add, number = swap

const num = (v: string) => (v === "" ? NaN : Number(v));

function NumCell({ label, value, onChange, step, placeholder, allowEmpty }: { label: string; value: number | null; onChange: (v: number | null) => void; step?: string; placeholder?: string; allowEmpty?: boolean }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-center text-[11px] font-medium text-faint">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={step ?? "1"}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => {
          const n = num(e.target.value);
          if (Number.isNaN(n)) {
            if (allowEmpty) onChange(null);
            return;
          }
          onChange(n);
        }}
        className="num h-11 w-full min-w-0 rounded-xl bg-raised px-1 text-center text-[16px] font-semibold placeholder:font-normal placeholder:text-faint transition hover:bg-hover focus:bg-hover focus:outline-none focus:ring-1 focus:ring-accent/70"
      />
    </label>
  );
}

export function ProgramEditor({
  id,
  initial,
  library,
  gyms,
}: {
  id: number;
  initial: EditorProgram;
  library: LibraryExercise[];
  gyms: { id: number; name: string; equipment: string[] }[];
}) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const [picker, setPicker] = useState<Target | null>(null);
  // One exercise is open for editing at a time; the rest read as one-line summaries.
  const [openEx, setOpenEx] = useState<string | null>(null);
  const byId = new Map(library.map((e) => [e.id, e]));
  const gym = gyms.find((g) => g.id === p.gymProfileId);

  const update = (fn: (draft: EditorProgram) => void) => {
    const draft: EditorProgram = structuredClone(p);
    fn(draft);
    setP(draft);
    setDirty(true);
    setSaved(false);
  };
  const setEx = (day: number, i: number, patch: Partial<EditorExercise>) => update((d) => Object.assign(d.days[day].exercises[i], patch));
  const move = <T,>(arr: T[], i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  };

  const save = () =>
    start(async () => {
      await saveProgram(id, p);
      setDirty(false);
      setSaved(true);
      router.refresh();
    });

  const strength = p.goal === "strength";
  const onPick = (e: LibraryExercise) => {
    if (!picker) return;
    update((d) => {
      const list = d.days[picker.day].exercises;
      if (picker.index == null) {
        list.push({ exerciseId: e.id, sets: 3, repMin: strength ? 5 : 8, repMax: strength ? 8 : 12, targetRir: 2, restSeconds: 120, supersetGroup: null, targetWeightKg: null, notes: "" });
      } else {
        // Swapping keeps sets and reps but clears the working weight: it belongs to the old lift.
        list[picker.index] = { ...list[picker.index], id: undefined, exerciseId: e.id, targetWeightKg: null };
      }
    });
  };

  return (
    <div className="space-y-3 pb-6 sm:space-y-4">
      <Disclosure
        title="Settings"
        icon={<Settings2 size={18} aria-hidden />}
        hint={`${p.goal === "strength" ? "Strength" : "Muscle"}${p.deloadEveryWeeks ? ` · deload every ${p.deloadEveryWeeks} wk` : ""}`}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2">
            <Input value={p.name} onChange={(e) => update((d) => void (d.name = e.target.value))} />
          </Field>
          <Field label="Goal">
            <Select value={p.goal} onChange={(e) => update((d) => void (d.goal = e.target.value))}>
              <option value="hypertrophy">Muscle growth</option>
              <option value="strength">Strength</option>
            </Select>
          </Field>
          <Field label="Gym" hint="Filters the exercise list.">
            <Select value={p.gymProfileId ?? ""} onChange={(e) => update((d) => void (d.gymProfileId = Number(e.target.value) || null))}>
              <option value="">Any gym</option>
              {gyms.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Rep periodisation" hint={PERIODISATIONS.find((x) => x.id === p.periodisation)?.hint}>
            <Select value={p.periodisation} onChange={(e) => update((d) => void (d.periodisation = e.target.value))}>
              {PERIODISATIONS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Deload week" hint="Fewer sets at about 90% of the weight.">
            <Select value={p.deloadEveryWeeks} onChange={(e) => update((d) => void (d.deloadEveryWeeks = Number(e.target.value)))}>
              <option value={0}>None scheduled</option>
              {[3, 4, 5, 6, 7, 8, 10, 12].map((w) => (
                <option key={w} value={w}>
                  Every {w} weeks
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Week 1 starts" hint="Periodisation and deloads count from here.">
            <Input type="date" value={p.startDate ?? ""} onChange={(e) => update((d) => void (d.startDate = e.target.value || null))} />
          </Field>
        </div>
      </Disclosure>

      {p.days.map((day, di) => (
        <section key={day.id ?? `new-${di}`} className="card overflow-hidden">
          <div className="flex items-center gap-1 py-2 pl-3 pr-1.5 sm:pl-4">
            <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/8 text-[12px] font-semibold text-muted">{di + 1}</span>
            <input
              aria-label={`Day ${di + 1} name`}
              value={day.name}
              onChange={(e) => update((d) => void (d.days[di].name = e.target.value))}
              className="h-11 min-w-0 flex-1 rounded-xl bg-transparent px-2 text-[20px] font-semibold tracking-[-0.02em] transition hover:bg-white/5 focus:bg-white/6 focus:outline-none"
            />
            <button type="button" aria-label="Move day up" disabled={di === 0} onClick={() => (setOpenEx(null), update((d) => move(d.days, di, -1)))} className={iconBtnCls}>
              <ArrowUp size={18} />
            </button>
            <button type="button" aria-label="Move day down" disabled={di === p.days.length - 1} onClick={() => (setOpenEx(null), update((d) => move(d.days, di, 1)))} className={iconBtnCls}>
              <ArrowDown size={18} />
            </button>
            <button type="button" aria-label="Delete day" onClick={() => (setOpenEx(null), update((d) => void d.days.splice(di, 1)))} className={iconBtnCls}>
              <Trash2 size={18} />
            </button>
          </div>

          <ul>
            {day.exercises.map((ex, i) => {
              const info = byId.get(ex.exerciseId);
              const unavailable = gym && info && !gym.equipment.includes(info.equipment);
              const key = `${di}:${i}`;
              const isOpen = openEx === key;
              return (
                <li key={ex.id ?? `n${i}-${ex.exerciseId}`} className="border-t border-line">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenEx(isOpen ? null : key)}
                    className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-white/4 sm:px-5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{info?.name ?? "Unknown exercise"}</span>
                      <span className="num block truncate text-[12px] text-faint">
                        {ex.sets} × {ex.repMin}
                        {ex.repMax !== ex.repMin ? `–${ex.repMax}` : ""} · RIR {ex.targetRir} · rest {ex.restSeconds}s
                        {ex.targetWeightKg != null ? ` · ${ex.targetWeightKg} kg` : ""}
                        {ex.supersetGroup ? ` · superset ${ex.supersetGroup}` : ""}
                        {unavailable ? <span className="text-accent-soft"> · not at {gym.name}</span> : ""}
                      </span>
                    </span>
                    <ChevronDown size={18} aria-hidden className={cx("shrink-0 text-faint transition-transform duration-200", isOpen && "rotate-180")} />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 sm:px-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[12px] capitalize text-faint">
                          {info?.muscleGroup} · {info?.equipment}
                        </span>
                        <div className="-mr-2 flex">
                          <button type="button" aria-label="Swap exercise" title="Swap" onClick={() => setPicker({ day: di, index: i })} className={iconBtnCls}>
                            <Repeat size={17} />
                          </button>
                          <button
                            type="button"
                            aria-label="Move exercise up"
                            disabled={i === 0}
                            onClick={() => (setOpenEx(`${di}:${i - 1}`), update((d) => move(d.days[di].exercises, i, -1)))}
                            className={iconBtnCls}
                          >
                            <ArrowUp size={17} />
                          </button>
                          <button
                            type="button"
                            aria-label="Move exercise down"
                            disabled={i === day.exercises.length - 1}
                            onClick={() => (setOpenEx(`${di}:${i + 1}`), update((d) => move(d.days[di].exercises, i, 1)))}
                            className={iconBtnCls}
                          >
                            <ArrowDown size={17} />
                          </button>
                          <button type="button" aria-label="Remove exercise" onClick={() => (setOpenEx(null), update((d) => void d.days[di].exercises.splice(i, 1)))} className={iconBtnCls}>
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </div>
                      <div className="mt-1 grid grid-cols-4 gap-x-2 gap-y-2.5 sm:grid-cols-7">
                        <NumCell label="Sets" value={ex.sets} onChange={(v) => setEx(di, i, { sets: v ?? 1 })} />
                        <NumCell label="Min reps" value={ex.repMin} onChange={(v) => setEx(di, i, { repMin: v ?? 1 })} />
                        <NumCell label="Max reps" value={ex.repMax} onChange={(v) => setEx(di, i, { repMax: v ?? 1 })} />
                        <NumCell label="RIR" value={ex.targetRir} onChange={(v) => setEx(di, i, { targetRir: v ?? 0 })} />
                        <NumCell label="Rest, s" value={ex.restSeconds} onChange={(v) => setEx(di, i, { restSeconds: v ?? 0 })} />
                        <NumCell label="Weight, kg" value={ex.targetWeightKg} step="0.5" placeholder="auto" allowEmpty onChange={(v) => setEx(di, i, { targetWeightKg: v })} />
                        <NumCell label="Superset" value={ex.supersetGroup} placeholder="–" allowEmpty onChange={(v) => setEx(di, i, { supersetGroup: v || null })} />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className={cx("px-4 py-3 sm:px-5", "border-t border-line")}>
            {day.exercises.length === 0 && <p className="mb-3 text-[14px] text-faint">No exercises on this day yet.</p>}
            <Button type="button" size="sm" onClick={() => setPicker({ day: di, index: null })}>
              <Plus size={16} strokeWidth={2.4} aria-hidden /> Add exercise
            </Button>
          </div>
        </section>
      ))}

      <Button type="button" className="w-full sm:w-auto" onClick={() => update((d) => void d.days.push({ name: `Day ${d.days.length + 1}`, exercises: [] }))}>
        <Plus size={17} strokeWidth={2.4} aria-hidden /> Add day
      </Button>
      <p className="max-w-xl text-[13px] text-faint">Tap an exercise to edit it. Give two exercises on a day the same superset number to pair them. Leave weight on auto and your first session sets it.</p>

      <div className="glass fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-full p-2 pl-5 lg:inset-x-auto lg:bottom-8 lg:right-8 lg:min-w-[20rem]">
        <span className="min-w-0 truncate text-[14px] font-medium text-muted" role="status">
          {pending ? "Saving…" : dirty ? "Unsaved changes" : saved ? "Saved" : "No changes"}
        </span>
        <Button type="button" variant="primary" disabled={pending || !dirty} onClick={save}>
          Save program
        </Button>
      </div>

      <ExercisePicker
        open={picker != null}
        onClose={() => setPicker(null)}
        onPick={onPick}
        library={library}
        allowedEquipment={gym?.equipment ?? null}
        title={picker?.index != null ? "Swap exercise" : "Add exercise"}
        preferPattern={picker?.index != null ? byId.get(p.days[picker.day].exercises[picker.index]?.exerciseId)?.pattern : undefined}
      />
    </div>
  );
}
