"use client";

import { useState } from "react";
import { Segmented, Submit } from "@/components/client";
import { Field, Select } from "@/components/ui";
import { chipCls, miniLabel } from "@/components/workouts/bits";
import { PERIODISATIONS, SPLITS, splitsForDays } from "@/lib/training";
import { generateProgramAction } from "../actions";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="mb-4 flex items-center gap-2.5 text-[17px] font-semibold tracking-[-0.01em]">
        <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-[12px] font-semibold text-muted">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function MuscleChips({ name, muscles, selected, onToggle, disabled }: { name: string; muscles: string[]; selected: string[]; onToggle: (m: string) => void; disabled: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {muscles.map((m) => {
        const on = selected.includes(m);
        return (
          <button key={m} type="button" aria-pressed={on} disabled={disabled.includes(m)} onClick={() => onToggle(m)} className={chipCls(on)}>
            {cap(m)}
            {on && <input type="hidden" name={name} value={m} />}
          </button>
        );
      })}
    </div>
  );
}

export function GeneratorForm({ gyms, muscles, defaultDeload }: { gyms: { id: number; name: string; isDefault: boolean }[]; muscles: string[]; defaultDeload: number }) {
  const [goal, setGoal] = useState<"hypertrophy" | "strength">("hypertrophy");
  const [experience, setExperience] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [days, setDays] = useState(4);
  const options = splitsForDays(days);
  const [split, setSplit] = useState("upper_lower");
  const activeSplit = options.includes(split) ? split : options[0];
  const [minutes, setMinutes] = useState("60");
  const [emphasise, setEmphasise] = useState<string[]>([]);
  const [avoid, setAvoid] = useState<string[]>([]);
  const toggle = (list: string[], set: (v: string[]) => void) => (m: string) => set(list.includes(m) ? list.filter((x) => x !== m) : [...list, m]);

  return (
    <form action={generateProgramAction} className="space-y-3 sm:space-y-4">
      <input type="hidden" name="goal" value={goal} />
      <input type="hidden" name="experience" value={experience} />
      <input type="hidden" name="daysPerWeek" value={days} />
      <input type="hidden" name="split" value={activeSplit} />
      <input type="hidden" name="sessionMinutes" value={minutes} />

      <Step n={1} title="Goal and experience">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className={miniLabel}>Goal</span>
            <Segmented className="w-full" label="Goal" value={goal} onChange={setGoal} options={[{ value: "hypertrophy", label: "Muscle growth" }, { value: "strength", label: "Strength" }]} />
          </div>
          <div>
            <span className={miniLabel}>Experience</span>
            <Segmented
              className="w-full"
              label="Experience"
              value={experience}
              onChange={setExperience}
              options={[{ value: "beginner", label: "Beginner" }, { value: "intermediate", label: "Intermediate" }, { value: "advanced", label: "Advanced" }]}
            />
          </div>
        </div>
      </Step>

      <Step n={2} title="Schedule">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className={miniLabel}>Days per week</span>
              <Segmented className="w-full" label="Days per week" value={String(days)} onChange={(v) => setDays(Number(v))} options={[2, 3, 4, 5, 6].map((d) => ({ value: String(d), label: String(d) }))} />
            </div>
            <div>
              <span className={miniLabel}>Session length, minutes</span>
              <Segmented className="w-full" label="Session length in minutes" value={minutes} onChange={setMinutes} options={["30", "45", "60", "75", "90"].map((m) => ({ value: m, label: m }))} />
            </div>
          </div>
          <div>
            <span className={miniLabel}>Split</span>
            <div className="flex flex-wrap gap-1.5">
              {options.map((id) => (
                <button key={id} type="button" aria-pressed={id === activeSplit} onClick={() => setSplit(id)} className={chipCls(id === activeSplit)}>
                  {SPLITS[id].label}
                  {id === "ppl" && days === 5 ? " + Upper / Lower" : ""}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Step>

      <Step n={3} title="Equipment">
        <Field label="Gym" hint="Only exercises this gym has equipment for are used.">
          <Select name="gymProfileId" defaultValue={gyms.find((g) => g.isDefault)?.id ?? gyms[0]?.id ?? ""}>
            {gyms.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        </Field>
      </Step>

      <Step n={4} title="Muscle focus">
        <div className="space-y-4">
          <div>
            <span className={miniLabel}>Emphasise, with extra sets</span>
            <MuscleChips name="emphasise" muscles={muscles} selected={emphasise} onToggle={toggle(emphasise, setEmphasise)} disabled={avoid} />
          </div>
          <div>
            <span className={miniLabel}>Leave out</span>
            <MuscleChips name="avoid" muscles={muscles} selected={avoid} onToggle={toggle(avoid, setAvoid)} disabled={emphasise} />
          </div>
        </div>
      </Step>

      <Step n={5} title="Progression style">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Rep periodisation" hint="You can change this later.">
            <Select name="periodisation" defaultValue="static">
              {PERIODISATIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}: {p.hint}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Deload week">
            <Select name="deload" defaultValue="default">
              <option value="default">{defaultDeload > 0 ? `My default (every ${defaultDeload} weeks)` : "My default (none)"}</option>
              <option value="none">No scheduled deload</option>
              {[4, 5, 6, 7, 8].map((w) => (
                <option key={w} value={w}>
                  Every {w} weeks
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Step>

      <Submit size="lg" className="w-full sm:w-auto sm:min-w-56" pendingText="Building…">
        Generate program
      </Submit>
    </form>
  );
}
