"use client";

import { useState } from "react";
import { Segmented, Submit } from "@/components/client";
import { Card, Field, Select, cx } from "@/components/ui";
import { PERIODISATIONS, SPLITS, splitsForDays } from "@/lib/training";
import { generateProgramAction } from "../actions";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function MuscleChips({ name, muscles, selected, onToggle, disabled }: { name: string; muscles: string[]; selected: string[]; onToggle: (m: string) => void; disabled: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {muscles.map((m) => {
        const on = selected.includes(m);
        return (
          <button
            key={m}
            type="button"
            aria-pressed={on}
            disabled={disabled.includes(m)}
            onClick={() => onToggle(m)}
            className={cx(
              "rounded-full border px-3 py-2 text-sm transition disabled:opacity-30",
              on ? "border-accent/40 bg-accent/15 text-accent-soft" : "border-line text-muted hover:bg-white/8 hover:text-fg",
            )}
          >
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
    <form action={generateProgramAction} className="space-y-4">
      <input type="hidden" name="goal" value={goal} />
      <input type="hidden" name="experience" value={experience} />
      <input type="hidden" name="daysPerWeek" value={days} />
      <input type="hidden" name="split" value={activeSplit} />
      <input type="hidden" name="sessionMinutes" value={minutes} />

      <Card title="1. Goal and experience">
        <div className="flex flex-wrap gap-3">
          <Segmented label="Goal" value={goal} onChange={setGoal} options={[{ value: "hypertrophy", label: "Muscle growth" }, { value: "strength", label: "Strength" }]} />
          <Segmented
            label="Experience"
            value={experience}
            onChange={setExperience}
            options={[{ value: "beginner", label: "Beginner" }, { value: "intermediate", label: "Intermediate" }, { value: "advanced", label: "Advanced" }]}
          />
        </div>
      </Card>

      <Card title="2. Schedule">
        <div className="space-y-3">
          <div>
            <div className="mb-1 text-xs font-medium text-muted">Days per week</div>
            <Segmented label="Days per week" value={String(days)} onChange={(v) => setDays(Number(v))} options={[2, 3, 4, 5, 6].map((d) => ({ value: String(d), label: String(d) }))} />
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-muted">Split</div>
            <div className="flex flex-wrap gap-2">
              {options.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={id === activeSplit}
                  onClick={() => setSplit(id)}
                  className={cx(
                    "rounded-xl border px-3.5 py-2.5 text-sm transition",
                    id === activeSplit ? "border-accent/40 bg-accent/15 text-accent-soft" : "border-line text-muted hover:bg-white/8 hover:text-fg",
                  )}
                >
                  {SPLITS[id].label}
                  {id === "ppl" && days === 5 ? " + Upper / Lower" : ""}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-muted">Session length</div>
            <Segmented label="Session length" value={minutes} onChange={setMinutes} options={["30", "45", "60", "75", "90"].map((m) => ({ value: m, label: `${m} min` }))} />
          </div>
        </div>
      </Card>

      <Card title="3. Equipment">
        <Field label="Gym" hint="Only exercises this gym has equipment for are used. Manage gyms under Gym profiles.">
          <Select name="gymProfileId" defaultValue={gyms.find((g) => g.isDefault)?.id ?? gyms[0]?.id ?? ""}>
            {gyms.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        </Field>
      </Card>

      <Card title="4. Muscle focus">
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 text-xs font-medium text-muted">Emphasise (extra sets, never trimmed)</div>
            <MuscleChips name="emphasise" muscles={muscles} selected={emphasise} onToggle={toggle(emphasise, setEmphasise)} disabled={avoid} />
          </div>
          <div>
            <div className="mb-1.5 text-xs font-medium text-muted">Leave out</div>
            <MuscleChips name="avoid" muscles={muscles} selected={avoid} onToggle={toggle(avoid, setAvoid)} disabled={emphasise} />
          </div>
        </div>
      </Card>

      <Card title="5. Progression style">
        <div className="grid gap-3 sm:grid-cols-2">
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
      </Card>

      <Submit size="lg" className="w-full sm:w-auto" pendingText="Building…">
        Generate program
      </Submit>
    </form>
  );
}
