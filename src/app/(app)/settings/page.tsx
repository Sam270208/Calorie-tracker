import Link from "next/link";
import { Submit } from "@/components/client";
import { ImportData } from "@/components/settings/ImportData";
import { ImportWorkouts } from "@/components/settings/ImportWorkouts";
import { Dumbbell, HardDriveDownload, Sparkles, UserRound } from "lucide-react";
import { Disclosure, Field, Input, PageHeader, Select, btn } from "@/components/ui";
import { hasAI } from "@/lib/ai/client";
import { WEEKDAYS } from "@/lib/dates";
import { getSettings } from "@/lib/seed";
import { saveProfile, saveTraining } from "./actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const s = await getSettings();
  const ai = hasAI();
  const plates = Array.isArray(s.plates) ? (s.plates as number[]).join(", ") : "";
  return (
    <>
      <PageHeader title="Settings" subtitle={s.onboarded ? undefined : "Start here: your details set your first energy (kJ) and macro targets."} />
      {/* Each group is one row that opens in place, so the screen reads as a short list. */}
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2">
        <Disclosure
          title="Profile and goal"
          icon={<UserRound size={18} aria-hidden />}
          hint={s.onboarded ? (s.goal === "maintain" ? "Maintain" : `${s.goal === "lose" ? "Lose" : "Gain"} ${s.targetRateKg} kg / wk`) : undefined}
          open={!s.onboarded}
        >
          <form action={saveProfile} className="grid grid-cols-2 gap-x-3 gap-y-4">
            <Field label="Name" className="col-span-2">
              <Input name="name" defaultValue={s.name} placeholder="Your name" autoComplete="name" />
            </Field>
            <Field label="Sex">
              <Select name="sex" defaultValue={s.sex}>
                <option value="male">Male</option>
                <option value="female">Female</option>
              </Select>
            </Field>
            <Field label="Age">
              <Input name="age" inputMode="numeric" defaultValue={s.age} required />
            </Field>
            <Field label="Height (cm)">
              <Input name="heightCm" inputMode="decimal" defaultValue={s.heightCm} required />
            </Field>
            <Field label="Current weight (kg)">
              <Input name="weightKg" inputMode="decimal" defaultValue={s.weightKg} required />
            </Field>
            <Field label="Goal">
              <Select name="goal" defaultValue={s.goal}>
                <option value="lose">Lose weight</option>
                <option value="maintain">Maintain</option>
                <option value="gain">Gain weight</option>
              </Select>
            </Field>
            <Field label="Rate (kg per week)" hint="Ignored when maintaining">
              <Select name="targetRateKg" defaultValue={String(s.targetRateKg)}>
                {[0.25, 0.5, 0.75, 1].map((r) => (
                  <option key={r} value={r}>
                    {r} kg
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Goal weight (kg)" hint="Optional. Leave blank for none">
              <Input name="goalWeightKg" inputMode="decimal" defaultValue={s.goalWeightKg ?? ""} placeholder="e.g. 75" />
            </Field>
            <Field label="Day-to-day activity" hint="Only used for the starting estimate">
              <Select name="activityFactor" defaultValue={String(s.activityFactor)}>
                <option value="1.2">Mostly sitting</option>
                <option value="1.4">Lightly active</option>
                <option value="1.6">Active</option>
                <option value="1.8">Very active</option>
              </Select>
            </Field>
            <Field label="Check-in day">
              <Select name="checkInDay" defaultValue={s.checkInDay}>
                {WEEKDAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Protein (g per kg)">
              <Input name="proteinPerKg" inputMode="decimal" defaultValue={s.proteinPerKg} />
            </Field>
            {s.onboarded && (
              <label className="col-span-2 flex min-h-11 items-center gap-3 text-[15px]">
                <input type="checkbox" name="recalculate" className="h-5 w-5" />
                Recalculate my energy and macro targets now
              </label>
            )}
            <div className="col-span-2">
              <Submit>{s.onboarded ? "Save profile" : "Save and set my targets"}</Submit>
              <p className="mt-2 text-xs text-faint">Changing your goal or rate sets new targets straight away. Otherwise targets only change at your weekly check-in.</p>
            </div>
          </form>
        </Disclosure>

        <div className="space-y-3 sm:space-y-4">
          <Disclosure title="Training defaults" icon={<Dumbbell size={18} aria-hidden />} hint={`Rest ${s.restSeconds}s`}>
            <form action={saveTraining} className="grid grid-cols-2 gap-x-3 gap-y-4">
              <Field label="Upper-body step (kg)">
                <Input name="incUpperKg" inputMode="decimal" defaultValue={s.incUpperKg} />
              </Field>
              <Field label="Lower-body step (kg)">
                <Input name="incLowerKg" inputMode="decimal" defaultValue={s.incLowerKg} />
              </Field>
              <Field label="Or percent of the weight" hint="The smaller of the two is used">
                <Input name="incPercent" inputMode="decimal" defaultValue={s.incPercent} />
              </Field>
              <Field label="Deload every (weeks)" hint="0 turns it off; default for new programs">
                <Input name="deloadEveryWeeks" inputMode="numeric" defaultValue={s.deloadEveryWeeks} />
              </Field>
              <Field label="Rest timer (seconds)">
                <Input name="restSeconds" inputMode="numeric" defaultValue={s.restSeconds} />
              </Field>
              <Field label="Bar weight (kg)">
                <Input name="barWeightKg" inputMode="decimal" defaultValue={s.barWeightKg} />
              </Field>
              <Field label="Plates I have (kg)" hint="Used by the plate calculator" className="col-span-2">
                <Input name="plates" defaultValue={plates} />
              </Field>
              <div className="col-span-2 flex flex-wrap items-center gap-3">
                <Submit variant="soft">Save training defaults</Submit>
                <Link href="/programs/gyms" className="text-[14px] font-medium text-accent-soft hover:underline">
                  Manage gym profiles
                </Link>
              </div>
            </form>
          </Disclosure>

          <Disclosure title="Your data" icon={<HardDriveDownload size={18} aria-hidden />} hint="Export, import">
            <p className="mb-4 text-[14px] text-muted">Everything in the app is yours. Download it any time.</p>
            <div className="flex flex-wrap gap-2">
              <a href="/api/export?format=json" className={btn({ variant: "primary" })}>
                Download everything (JSON)
              </a>
              <a href="/api/export?format=food" className={btn()}>
                Food log CSV
              </a>
              <a href="/api/export?format=weight" className={btn()}>
                Weight CSV
              </a>
              <a href="/api/export?format=workouts" className={btn()}>
                Workouts CSV
              </a>
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <ImportData />
              <p className="mt-2 text-xs text-faint">Importing replaces all current data with the backup. Download a fresh backup first if you are unsure.</p>
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <ImportWorkouts />
              <p className="mt-2 text-xs text-faint">Adds workouts from another app&apos;s CSV export (one row per set). Nothing is replaced, and importing the same file twice adds nothing new.</p>
            </div>
          </Disclosure>

          <Disclosure
            title="Claude"
            icon={<Sparkles size={18} aria-hidden />}
            hint={
              <span className="flex items-center gap-1.5 font-sans">
                <span className={`h-2 w-2 rounded-full ${ai ? "bg-carbs" : "bg-white/25"}`} aria-hidden />
                {ai ? "Connected" : "Not connected"}
              </span>
            }
          >
            <p className="text-[13px] leading-relaxed text-muted">
              {ai
                ? "Photo food logging, the coach and plan import are on. Usage is billed to your Anthropic account."
                : "Add ANTHROPIC_API_KEY in Vercel (Settings, Environment Variables) and redeploy to turn on photo food logging, the coach and plan import."}
            </p>
          </Disclosure>
        </div>
      </div>
    </>
  );
}
