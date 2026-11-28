"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, Repeat, Trash2 } from "lucide-react";
import { Button, Card, Field, Input, Select, cx, inputCls } from "@/components/ui";
import { ExercisePicker, type LibraryExercise } from "@/components/workouts/ExercisePicker";
import { PERIODISATIONS } from "@/lib/training";
import { saveProgram, type EditorExercise, type EditorProgram } from "../actions";

type Target = { day: number; index: number | null }; // index null = add, number = swap

const num = (v: string) => (v === "" ? NaN : Number(v));

function NumCell({ label, value, onChange, step, placeholder, allowEmpty }: { label: string; value: number | null; onChange: (v: number | null) => void; step?: string; placeholder?: string; allowEmpty?: boolean }) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-[11px] text-faint">{label}</span>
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
        className={cx(inputCls, "px-2 py-2 text-center tabular-nums")}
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
    <div className="space-y-4 pb-20">
      <Card title="Program">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2">
            <Input value={p.name} onChange={(e) => update((d) => void (d.name = e.target.value))} />
          </Field>
          <Field label="Goal">
            <Select value={p.goal} onChange={(e) => update((d) => void (d.goal = e.target.value))}>
              <option value="hypertrophy">Muscle growth</option>
              <option value="strength">Strength</option>
            </Select>
          </Field>
          <Field label="Gym" hint="Used to filter the exercise list.">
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
          <Field label="Deload week" hint="A lighter week: fewer sets at about 90% of the weight.">
            <Select value={p.deloadEveryWeeks} onChange={(e) => update((d) => void (d.deloadEveryWeeks = Number(e.target.value)))}>
              <option value={0}>None scheduled</option>
              {[3, 4, 5, 6, 7, 8, 10, 12].map((w) => (
                <option key={w} value={w}>
                  Every {w} weeks
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Week 1 starts" hint="Periodisation and deloads count from this date.">
            <Input type="date" value={p.startDate ?? ""} onChange={(e) => update((d) => void (d.startDate = e.target.value || null))} />
          </Field>
        </div>
      </Card>

      {p.days.map((day, di) => (
        <Card key={day.id ?? `new-${di}`}>
          <div className="mb-3 flex items-center gap-2">
            <Input aria-label={`Day ${di + 1} name`} value={day.name} onChange={(e) => update((d) => void (d.days[di].name = e.target.value))} className="font-semibold" />
            <button type="button" aria-label="Move day up" disabled={di === 0} onClick={() => update((d) => move(d.days, di, -1))} className="rounded-lg p-2 text-muted hover:bg-white/10 hover:text-fg disabled:opacity-30">
              <ArrowUp size={18} />
            </button>
            <button type="button" aria-label="Move day down" disabled={di === p.days.length - 1} onClick={() => update((d) => move(d.days, di, 1))} className="rounded-lg p-2 text-muted hover:bg-white/10 hover:text-fg disabled:opacity-30">
              <ArrowDown size={18} />
            </button>
            <button type="button" aria-label="Delete day" onClick={() => update((d) => void d.days.splice(di, 1))} className="rounded-lg p-2 text-muted hover:bg-white/10 hover:text-fg">
              <Trash2 size={18} />
            </button>
          </div>

          <ul className="space-y-3">
            {day.exercises.map((ex, i) => {
              const info = byId.get(ex.exerciseId);
              return (
                <li key={ex.id ?? `n${i}-${ex.exerciseId}`} className="rounded-2xl border border-line bg-white/3 p-3">
                  <div className="flex items-center gap-1">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{info?.name ?? "Unknown exercise"}</div>
                      <div className="text-xs text-faint">
                        {info?.muscleGroup} · {info?.equipment}
                        {gym && info && !gym.equipment.includes(info.equipment) ? ` · not available at ${gym.name}` : ""}
                      </div>
                    </div>
                    <button type="button" aria-label="Swap exercise" title="Swap" onClick={() => setPicker({ day: di, index: i })} className="rounded-lg p-2 text-muted hover:bg-white/10 hover:text-fg">
                      <Repeat size={17} />
                    </button>
                    <button type="button" aria-label="Move exercise up" disabled={i === 0} onClick={() => update((d) => move(d.days[di].exercises, i, -1))} className="rounded-lg p-2 text-muted hover:bg-white/10 hover:text-fg disabled:opacity-30">
                      <ArrowUp size={17} />
                    </button>
                    <button type="button" aria-label="Move exercise down" disabled={i === day.exercises.length - 1} onClick={() => update((d) => move(d.days[di].exercises, i, 1))} className="rounded-lg p-2 text-muted hover:bg-white/10 hover:text-fg disabled:opacity-30">
                      <ArrowDown size={17} />
                    </button>
                    <button type="button" aria-label="Remove exercise" onClick={() => update((d) => void d.days[di].exercises.splice(i, 1))} className="rounded-lg p-2 text-muted hover:bg-white/10 hover:text-fg">
                      <Trash2 size={17} />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
                    <NumCell label="Sets" value={ex.sets} onChange={(v) => setEx(di, i, { sets: v ?? 1 })} />
                    <NumCell label="Reps min" value={ex.repMin} onChange={(v) => setEx(di, i, { repMin: v ?? 1 })} />
                    <NumCell label="Reps max" value={ex.repMax} onChange={(v) => setEx(di, i, { repMax: v ?? 1 })} />
                    <NumCell label="RIR" value={ex.targetRir} onChange={(v) => setEx(di, i, { targetRir: v ?? 0 })} />
                    <NumCell label="Rest (s)" value={ex.restSeconds} onChange={(v) => setEx(di, i, { restSeconds: v ?? 0 })} />
                    <NumCell label="Weight kg" value={ex.targetWeightKg} step="0.5" placeholder="auto" allowEmpty onChange={(v) => setEx(di, i, { targetWeightKg: v })} />
                    <NumCell label="Superset" value={ex.supersetGroup} placeholder="none" allowEmpty onChange={(v) => setEx(di, i, { supersetGroup: v || null })} />
                  </div>
                </li>
              );
            })}
          </ul>
          {day.exercises.length === 0 && <p className="text-sm text-faint">No exercises on this day yet.</p>}
          <Button type="button" size="sm" className="mt-3" onClick={() => setPicker({ day: di, index: null })}>
            <Plus size={16} aria-hidden /> Add exercise
          </Button>
        </Card>
      ))}

      <Button type="button" onClick={() => update((d) => void d.days.push({ name: `Day ${d.days.length + 1}`, exercises: [] }))}>
        <Plus size={16} aria-hidden /> Add day
      </Button>
      <p className="text-xs text-faint">
        Give two exercises on a day the same superset number to pair them. Leave weight on auto and your first session sets it; Smart Progression moves it from there.
      </p>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink/80 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:left-auto lg:right-6 lg:bottom-6 lg:rounded-2xl lg:border">
        <div className="flex items-center justify-end gap-3">
          <span className="text-sm text-muted" role="status">
            {pending ? "Saving…" : dirty ? "Unsaved changes" : saved ? "Saved" : ""}
          </span>
          <Button type="button" variant="primary" disabled={pending || !dirty} onClick={save}>
            Save program
          </Button>
        </div>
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
