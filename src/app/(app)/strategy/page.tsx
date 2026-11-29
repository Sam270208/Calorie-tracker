import { CalendarClock, Flame, Scale, Target } from "lucide-react";
import { Badge, Bar, Card, Figure, LinkButton, PageHeader, SectionTitle, Tile, fmt } from "@/components/ui";
import { db } from "@/lib/db";
import { WEEKDAYS, diffDays, fmtDay, toDay } from "@/lib/dates";
import { getNutritionState } from "@/lib/nutrition-data";

export const metadata = { title: "Strategy" };

const fmtRate = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}`;
const Sub = ({ children }: { children: React.ReactNode }) => <p className="mt-2 text-[12px] leading-snug text-faint">{children}</p>;

export default async function StrategyPage() {
  const [s, history] = await Promise.all([
    getNutritionState(),
    db.weeklyTarget.findMany({ where: { status: "accepted" }, orderBy: { id: "desc" }, take: 8 }),
  ]);
  const days = diffDays(s.day, s.checkInDate);
  const { settings, targets, estimate } = s;
  const live = estimate.status === "live";
  const goalFigure = settings.goal === "maintain" ? "Maintain" : `${settings.goal === "lose" ? "−" : "+"}${settings.targetRateKg}`;

  return (
    <>
      <PageHeader
        title="Strategy"
        subtitle="Your goal, this week's targets, and what your own data says you burn."
        actions={
          <LinkButton href="/strategy/check-in" variant={s.checkInDue ? "primary" : "soft"}>
            {s.checkInDue ? "Start check-in" : "Check in early"}
          </LinkButton>
        }
      />
      {!settings.onboarded && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[22px] bg-accent/12 p-5">
          <p className="text-[15px]">These numbers use default details. Add your own to get proper targets.</p>
          <LinkButton href="/settings" variant="primary" size="sm">
            Open settings
          </LinkButton>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile label="Goal" icon={<Target size={15} aria-hidden />} color="var(--color-protein)">
          <Figure value={goalFigure} unit={settings.goal === "maintain" ? undefined : "kg / wk"} />
          <Sub>{s.rate != null ? `Trend is moving ${fmtRate(s.rate)} kg a week` : "Needs a week of weigh-ins to measure"}</Sub>
        </Tile>
        <Tile label="Trend weight" icon={<Scale size={15} aria-hidden />} color="var(--color-protein)" href="/progress">
          <Figure value={s.currentWeight.toFixed(1)} unit="kg" />
          <Sub>{s.hasWeighIns ? "Smoothed from your weigh-ins" : "From settings, no weigh-ins yet"}</Sub>
        </Tile>
        <Tile label="Expenditure" icon={<Flame size={15} aria-hidden />} color="var(--color-accent-soft)" action={<Badge tone={live ? "accent" : "neutral"}>{live ? "Live" : "Holding"}</Badge>}>
          <Figure value={fmt(s.tdee)} unit="kcal" />
          <Sub>{live ? "From your own data, updated daily" : s.tdeeSource === "last" ? "Your last estimate" : "Formula starting point"}</Sub>
        </Tile>
        <Tile label="Next check-in" icon={<CalendarClock size={15} aria-hidden />} color="var(--color-accent-soft)" href="/strategy/check-in">
          <Figure value={days <= 0 ? "Ready" : days} unit={days <= 0 ? undefined : days === 1 ? "day" : "days"} />
          <Sub>{days <= 0 ? "Takes under a minute" : `${fmtDay(s.checkInDate, { weekday: "long", day: "numeric", month: "short" })}. Every ${WEEKDAYS[settings.checkInDay]}`}</Sub>
        </Tile>
      </div>

      <SectionTitle>Daily targets</SectionTitle>
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Figure value={fmt(targets.calories)} unit="kcal" size="lg" />
          <Badge>{s.target ? `Since ${fmtDay(s.target.weekStart, { day: "numeric", month: "short" })}` : "Starting estimate"}</Badge>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-4">
          {(
            [
              ["Protein", targets.protein, targets.protein * 4, "var(--color-protein)", `${settings.proteinPerKg} g per kg`],
              ["Carbs", targets.carbs, targets.carbs * 4, "var(--color-carbs)", "The remainder"],
              ["Fat", targets.fat, targets.fat * 9, "var(--color-fat)", "About 25% of calories"],
            ] as const
          ).map(([label, g, kcal, color, how]) => (
            <div key={label} className="min-w-0">
              <div className="text-[12px] font-semibold" style={{ color }}>
                {label}
              </div>
              <div className="num mb-2 mt-0.5 text-[22px] font-semibold leading-tight">
                {g}
                <span className="ml-0.5 font-sans text-[13px] font-medium tracking-normal text-muted">g</span>
              </div>
              <Bar value={kcal} max={targets.calories} color={color} />
              <div className="mt-2 text-[12px] leading-snug text-faint">{how}</div>
            </div>
          ))}
        </div>
      </Card>

      <SectionTitle>How expenditure is worked out</SectionTitle>
      <Card>
        {live ? (
          <div className="grid grid-cols-3 gap-4">
            {(
              [
                ["Eaten per day", fmt(estimate.avgIntake), "kcal"],
                ["Trend change", fmtRate(estimate.trendChangeKg), "kg"],
                ["Burned per day", fmt(s.tdee), "kcal"],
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
          Over the last 14 days: average calories eaten, plus 7,700 kcal for every kilogram your trend weight dropped, divided by the days. It gets more accurate after 2 to 3 weeks
          of consistent logging.
        </p>
      </Card>

      {history.length > 0 && (
        <>
          <SectionTitle>Target history</SectionTitle>
          <section className="card overflow-hidden">
            <ul>
              {history.map((h, i) => (
                <li key={h.id} className="px-5">
                  <div className={`flex min-h-[56px] items-center justify-between gap-4 py-2.5 ${i > 0 ? "border-t border-line" : ""}`}>
                    <div className="min-w-0">
                      <div className="text-[15px]">{fmtDay(toDay(h.createdAt), { day: "numeric", month: "short", year: "numeric" })}</div>
                      {h.note && <div className="truncate text-[12px] text-faint">{h.note}</div>}
                    </div>
                    <div className="text-right">
                      <div className="num text-[15px] font-semibold">{fmt(h.calories)} kcal</div>
                      <div className="num text-[12px] text-faint">
                        P {h.protein} · C {h.carbs} · F {h.fat}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
