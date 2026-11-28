import { Badge, Bar, Card, LinkButton, PageHeader, Stat, fmt } from "@/components/ui";
import { db } from "@/lib/db";
import { WEEKDAYS, diffDays, fmtDay, toDay } from "@/lib/dates";
import { getNutritionState } from "@/lib/nutrition-data";

export const metadata = { title: "Strategy" };

const fmtRate = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}`;

export default async function StrategyPage() {
  const s = await getNutritionState();
  const history = await db.weeklyTarget.findMany({ where: { status: "accepted" }, orderBy: { id: "desc" }, take: 8 });
  const days = diffDays(s.day, s.checkInDate);
  const { settings, targets, estimate } = s;
  const goalText =
    settings.goal === "maintain" ? "Maintain weight" : `${settings.goal === "lose" ? "Lose" : "Gain"} ${settings.targetRateKg} kg per week`;

  return (
    <>
      <PageHeader
        title="Strategy"
        subtitle="Your goal, this week's targets and what your own data says you burn."
        actions={
          <LinkButton href="/strategy/check-in" variant={s.checkInDue ? "primary" : "soft"}>
            {s.checkInDue ? "Start check-in" : "Check in early"}
          </LinkButton>
        }
      />
      {!settings.onboarded && (
        <Card className="mb-4 border-accent/30">
          <p className="text-sm">
            These numbers use default details. Add your own in{" "}
            <a href="/settings" className="text-accent-soft underline">
              Settings
            </a>{" "}
            to get proper starting targets.
          </p>
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Goal">
          <div className="text-xl font-semibold">{goalText}</div>
          <p className="mt-1 text-sm text-muted">
            {s.rate != null ? (
              <>
                Trend weight is moving <span className="tabular-nums text-fg">{fmtRate(s.rate)} kg/week</span> (plan {fmtRate(s.goalRate)} kg/week).
              </>
            ) : (
              "Log your weight for a week or so and your real rate of change shows up here."
            )}
          </p>
          <p className="mt-3 text-sm text-muted">
            Current trend weight: <span className="tabular-nums text-fg">{s.currentWeight.toFixed(1)} kg</span>
            {!s.hasWeighIns && " (from settings, no weigh-ins yet)"}
          </p>
        </Card>

        <Card title="Next check-in">
          <div className="text-xl font-semibold">{days <= 0 ? "Ready now" : days === 1 ? "Tomorrow" : `In ${days} days`}</div>
          <p className="mt-1 text-sm text-muted">
            {days <= 0 ? "Takes under a minute." : fmtDay(s.checkInDate, { weekday: "long", day: "numeric", month: "long" })}. Check-in day is {WEEKDAYS[settings.checkInDay]}.
          </p>
          <p className="mt-3 text-sm text-muted">Each week the app compares your real rate of change with the plan and suggests new targets. You decide whether to accept them.</p>
        </Card>

        <Card title="Daily targets" action={s.target ? <Badge>since {fmtDay(s.target.weekStart, { day: "numeric", month: "short" })}</Badge> : <Badge>starting estimate</Badge>}>
          <Stat label="Calories" value={fmt(targets.calories)} unit="kcal" />
          <div className="mt-4 space-y-3 text-sm">
            {(
              [
                ["Protein", targets.protein, targets.protein * 4, "var(--color-protein)", `${settings.proteinPerKg} g per kg`],
                ["Carbs", targets.carbs, targets.carbs * 4, "var(--color-carbs)", "what is left"],
                ["Fat", targets.fat, targets.fat * 9, "var(--color-fat)", "about 25% of calories"],
              ] as const
            ).map(([label, g, kcal, color, how]) => (
              <div key={label}>
                <div className="mb-1 flex justify-between">
                  <span>
                    {label} <span className="text-xs text-faint">{how}</span>
                  </span>
                  <span className="tabular-nums">{g} g</span>
                </div>
                <Bar value={kcal} max={targets.calories} color={color} className="h-1.5" />
              </div>
            ))}
          </div>
        </Card>

        <Card title="Estimated expenditure" action={<Badge tone={estimate.status === "live" ? "accent" : "neutral"}>{estimate.status === "live" ? "From your data" : "Holding"}</Badge>}>
          <Stat label="Energy you burn per day" value={fmt(s.tdee)} unit="kcal" />
          {estimate.status === "live" ? (
            <p className="mt-3 text-sm text-muted">
              Over the last two weeks you ate {fmt(estimate.avgIntake)} kcal/day on average and your trend weight changed by{" "}
              {fmtRate(estimate.trendChangeKg)} kg. Recalculated every day.
            </p>
          ) : (
            <p className="mt-3 text-sm text-muted">
              {s.tdeeSource === "last" ? "Showing your last estimate." : "Showing a formula-based starting point (Mifflin-St Jeor)."} {estimate.reason} So far in the last 14 days:{" "}
              {estimate.foodDays} days of food and {estimate.weighIns} weigh-ins.
            </p>
          )}
          <p className="mt-2 text-xs text-faint">This gets more accurate after 2 to 3 weeks of consistent logging.</p>
        </Card>
      </div>

      {history.length > 0 && (
        <Card title="Target history" className="mt-4">
          <ul className="divide-y divide-white/6 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
                <span className="text-muted">{fmtDay(toDay(h.createdAt), { day: "numeric", month: "short", year: "numeric" })}</span>
                <span className="tabular-nums">
                  {fmt(h.calories)} kcal · P {h.protein} · C {h.carbs} · F {h.fat}
                </span>
                {h.note && <span className="w-full text-xs text-faint">{h.note}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
