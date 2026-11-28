import { Submit } from "@/components/client";
import { Badge, Card, LinkButton, PageHeader, fmt } from "@/components/ui";
import { addDays, fmtDay } from "@/lib/dates";
import { checkInCalories, macroTargets, partlyLoggedDays } from "@/lib/nutrition";
import { getNutritionState } from "@/lib/nutrition-data";
import { acceptTargets, saveExclusions } from "../actions";

export const metadata = { title: "Check-in" };

export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const step = (await searchParams).step === "2" ? 2 : 1;
  const s = await getNutritionState();

  if (step === 1) {
    const flagged = new Map(partlyLoggedDays(s.intake, s.day).map((d) => [d.date, d]));
    const days = Array.from({ length: 7 }, (_, i) => addDays(s.day, -(7 - i)));
    return (
      <>
        <PageHeader title="Weekly check-in" subtitle="Step 1 of 2 · Does last week's food log look complete?" />
        <form action={saveExclusions}>
          <Card>
            <p className="mb-3 text-sm text-muted">
              Days that look only partly logged would make your expenditure estimate read low. Tick any day to leave it out. Nothing is deleted, and a day without any
              food logged is skipped automatically.
            </p>
            <ul className="divide-y divide-white/6">
              {days.map((d) => {
                const kcal = s.intake.get(d) ?? 0;
                const flag = flagged.get(d);
                return (
                  <li key={d}>
                    <label className="flex cursor-pointer items-center gap-3 py-3">
                      <input type="checkbox" name="exclude" value={d} defaultChecked={Boolean(flag) || s.excluded.has(d)} disabled={kcal === 0} className="h-5 w-5 accent-amber-400" />
                      <span className="flex-1">
                        <span className="block text-sm">{fmtDay(d, { weekday: "long", day: "numeric", month: "short" })}</span>
                        {flag && <span className="block text-xs text-accent-soft">Looks partly logged (your typical day is about {fmt(flag.typical)} kcal)</span>}
                      </span>
                      <span className="text-sm tabular-nums text-muted">{kcal > 0 ? `${fmt(kcal)} kcal` : "not logged"}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </Card>
          <div className="mt-4 flex justify-end gap-2">
            <LinkButton href="/strategy" variant="ghost">
              Cancel
            </LinkButton>
            <Submit pendingText="Working…">Continue</Submit>
          </div>
        </form>
      </>
    );
  }

  const proposal = checkInCalories({ currentCalories: s.targets.calories, actual: s.rate, goal: s.goalRate });
  const next = macroTargets(proposal.calories, s.currentWeight, s.settings.proteinPerKg);
  const rows = [
    ["Calories", s.targets.calories, next.calories, "kcal"],
    ["Protein", s.targets.protein, next.protein, "g"],
    ["Carbs", s.targets.carbs, next.carbs, "g"],
    ["Fat", s.targets.fat, next.fat, "g"],
  ] as const;

  return (
    <>
      <PageHeader title="Weekly check-in" subtitle="Step 2 of 2 · Next week's targets" />
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{proposal.headline}</h2>
          {proposal.delta === 0 && <Badge>No change</Badge>}
        </div>
        <p className="mt-1 text-sm text-muted">{proposal.detail}</p>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-xs text-faint">
            <tr>
              <th className="py-1 font-medium"></th>
              <th className="py-1 text-right font-medium">This week</th>
              <th className="py-1 text-right font-medium">Next week</th>
              <th className="py-1 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6 tabular-nums">
            {rows.map(([label, a, b, unit]) => (
              <tr key={label}>
                <td className="py-2.5">{label}</td>
                <td className="py-2.5 text-right text-muted">
                  {fmt(a)} {unit}
                </td>
                <td className="py-2.5 text-right font-medium">
                  {fmt(b)} {unit}
                </td>
                <td className="py-2.5 text-right text-muted">{b === a ? "–" : `${b > a ? "+" : "−"}${fmt(Math.abs(b - a))}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-xs text-faint">
          Estimated expenditure: {fmt(s.tdee)} kcal/day ({s.estimate.status === "live" ? "from your data" : "holding"}). Protein is {s.settings.proteinPerKg} g per kg of your trend weight (
          {s.currentWeight.toFixed(1)} kg), fat is about 25% of calories and carbs take the rest.
        </p>
      </Card>
      <form action={acceptTargets} className="mt-4 flex flex-wrap justify-end gap-2">
        <LinkButton href="/strategy/check-in" variant="ghost">
          Back
        </LinkButton>
        {proposal.delta !== 0 && (
          <button name="choice" value="keep" className="rounded-xl border border-line bg-white/8 px-4 py-2.5 text-sm font-medium hover:bg-white/14">
            Keep current targets
          </button>
        )}
        <button name="choice" value="accept" className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-ink hover:bg-accent-soft">
          Accept targets
        </button>
      </form>
    </>
  );
}
