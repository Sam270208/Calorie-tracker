import { CalendarClock, Flame, Scale, Target } from "lucide-react";
import { Badge, Bar, Disclosure, Figure, LinkButton, PageHeader, SectionTitle, Tile } from "@/components/ui";
import { db } from "@/lib/db";
import { fmtKj, kcalTextToKj } from "@/lib/energy";
import { diffDays, fmtDay, toDay } from "@/lib/dates";
import { getNutritionState } from "@/lib/nutrition-data";

export const metadata = { title: "Strategy" };

const fmtRate = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}`;

export default async function StrategyPage() {
  const [s, rows] = await Promise.all([
    getNutritionState(),
    db.weeklyTarget.findMany({ where: { status: "accepted" }, orderBy: { id: "desc" }, take: 40 }),
  ]);
  // A check-in that keeps the same numbers, or saving settings twice, writes the
  // same target again. History shows each change once: the first time it was set.
  const history = rows.filter((h, i) => {
    const older = rows[i + 1];
    return !older || older.calories !== h.calories || older.protein !== h.protein || older.carbs !== h.carbs || older.fat !== h.fat;
  }).slice(0, 8);
  const days = diffDays(s.day, s.checkInDate);
  const { settings, targets, estimate } = s;
  const live = estimate.status === "live";
  const goalFigure = settings.goal === "maintain" ? "Maintain" : `${settings.goal === "lose" ? "−" : "+"}${settings.targetRateKg}`;

  return (
    <>
      <PageHeader
        title="Strategy"
        actions={
          <LinkButton href="/strategy/check-in" variant={s.checkInDue ? "primary" : "soft"}>
            {s.checkInDue ? "Start check-in" : "Check in early"}
          </LinkButton>
        }
      />
      {!settings.onboarded && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent/12 px-4 py-3">
          <p className="text-[15px] font-semibold">These numbers use default details.</p>
          <LinkButton href="/settings" variant="primary" size="sm">
            Open settings
          </LinkButton>
        </div>
      )}

      {/* What to eat each day is the answer this screen exists to give, so it leads. */}
      <section className="card-hero p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-accent-soft">
            <Flame size={15} aria-hidden /> Daily targets
          </h2>
          <Badge>{s.target ? `Since ${fmtDay(s.target.weekStart, { day: "numeric", month: "short" })}` : "Starting estimate"}</Badge>
        </div>
        <div className="num text-[44px] font-semibold leading-none">
          {fmtKj(targets.calories)}
          <span className="font-sans text-[15px] font-medium tracking-normal text-muted">{` kJ`}</span>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-4">
          {(
            [
              ["Protein", targets.protein, targets.protein * 4, "var(--color-protein)"],
              ["Carbs", targets.carbs, targets.carbs * 4, "var(--color-carbs)"],
              ["Fat", targets.fat, targets.fat * 9, "var(--color-fat)"],
            ] as const
          ).map(([label, g, kcal, color]) => (
            <div key={label} className="min-w-0">
              <div className="text-[12px] font-semibold" style={{ color }}>
                {label}
              </div>
              <div className="num mb-2 mt-0.5 text-[20px] font-semibold leading-tight">
                {g}
                <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{` g`}</span>
              </div>
              <Bar value={kcal} max={targets.calories} color={color} />
              <div className="num mt-1.5 text-[12px] text-muted">{Math.round((kcal / targets.calories) * 100)}% of energy</div>
            </div>
          ))}
        </div>
      </section>

      <SectionTitle>Where you are</SectionTitle>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile label="Goal" icon={<Target size={15} aria-hidden />} color="var(--color-protein)" sub={
            settings.goalWeightKg != null
              ? `${Math.abs(settings.goalWeightKg - s.currentWeight).toFixed(1)} kg to go to ${settings.goalWeightKg.toFixed(1)} kg`
              : s.rate != null
                ? `Trend is ${fmtRate(s.rate)} kg / wk`
                : "Needs a week of weigh-ins"
          }
        >
          <Figure value={goalFigure} unit={settings.goal === "maintain" ? undefined : "kg / wk"} />
        </Tile>
        <Tile label={s.hasWeighIns ? "Trend weight" : "Start weight"} icon={<Scale size={15} aria-hidden />} color="var(--color-protein)" href="/progress" sub={s.hasWeighIns ? "From your weigh-ins" : "From settings"}>
          <Figure value={s.currentWeight.toFixed(1)} unit="kg" />
        </Tile>
        <Tile
          label="Expenditure"
          icon={<Flame size={15} aria-hidden />}
          color="var(--color-accent-soft)"
          sub={live ? "Live, from your data" : s.tdeeSource === "last" ? "Holding your last estimate" : "Formula starting point"}
        >
          <Figure value={fmtKj(s.tdee)} unit="kJ" />
        </Tile>
        <Tile
          label="Next check-in"
          icon={<CalendarClock size={15} aria-hidden />}
          color="var(--color-accent-soft)"
          href="/strategy/check-in"
          sub={days <= 0 ? "Takes under a minute" : fmtDay(s.checkInDate, { weekday: "long", day: "numeric", month: "short" })}
        >
          <Figure value={days <= 0 ? "Ready" : days} unit={days <= 0 ? undefined : days === 1 ? "day" : "days"} />
        </Tile>
      </div>

      <Disclosure title="How expenditure is worked out" className="mt-3 sm:mt-4">
        {live ? (
          <div className="grid grid-cols-3 gap-4">
            {(
              [
                ["Eaten per day", fmtKj(estimate.avgIntake), "kJ"],
                ["Trend change", fmtRate(estimate.trendChangeKg), "kg"],
                ["Burned per day", fmtKj(s.tdee), "kJ"],
              ] as const
            ).map(([label, value, unit]) => (
              <div key={label} className="min-w-0">
                <div className="truncate text-[12px] text-faint">{label}</div>
                <div className="mt-1">
                  <Figure value={value} unit={unit} size="sm" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[15px] text-muted">
            {estimate.reason} So far in the last 14 days: <span className="num text-fg">{estimate.foodDays}</span> days of food and{" "}
            <span className="num text-fg">{estimate.weighIns}</span> weigh-ins.
          </p>
        )}
        <p className="mt-4 border-t border-line pt-3.5 text-[13px] leading-relaxed text-muted">
          Over the last 14 days: average kilojoules eaten, plus about 32,200 kJ for every kilogram your trend weight dropped, divided by the days. It gets more accurate after 2 to 3 weeks
          of consistent logging. Protein is {settings.proteinPerKg} g per kg, fat about 25% of energy, carbs the remainder.
        </p>
      </Disclosure>

      {history.length > 0 && (
        <>
          <SectionTitle>Target history</SectionTitle>
          <ul className="rows">
            {history.map((h) => (
              <li key={h.id} className="flex min-h-12 items-center justify-between gap-4 py-2">
                <div className="min-w-0">
                  <div className="text-[15px]">{fmtDay(toDay(h.createdAt), { day: "numeric", month: "short", year: "numeric" })}</div>
                  {h.note && <div className="truncate text-[12px] text-faint">{kcalTextToKj(h.note)}</div>}
                </div>
                <div className="shrink-0 text-right">
                  <div className="num text-[15px] font-semibold">{fmtKj(h.calories)} kJ</div>
                  <div className="num text-[12px] text-faint">
                    P {h.protein} · C {h.carbs} · F {h.fat}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
