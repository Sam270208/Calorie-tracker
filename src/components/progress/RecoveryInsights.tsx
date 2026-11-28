import { Footprints, HeartPulse, Moon, Thermometer, Wind } from "lucide-react";
import { BarChart, LineChart } from "@/components/charts";
import { EmptyState, Figure, LinkButton, Tile } from "@/components/ui";
import { addDays, rangeDays, today } from "@/lib/dates";
import { fmtSleep, getDailyMetrics } from "@/lib/wearables/read";

// Category colours from the design system.
const SLEEP = "#7d7aff";
const HEART = "#ff6482";
const BODY = "#64d2ff";
const ACTIVITY = "#30d158";
const WARM = "#ff9f0a";
const STAGE = "#bf5af2";

/** One chart card. Charts share a viewBox width, so phones get a taller drawing to stay readable. */
function Chart({ title, color, icon, children }: { title: string; color: string; icon?: React.ReactNode; children: (height: number) => React.ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold" style={{ color }}>
        {icon}
        {title}
      </h2>
      {children(190)}
    </section>
  );
}

/** Sleep and recovery trends from wearable data (imported, synced or typed in). */
export async function RecoveryInsights({ days = 90 }: { days?: number }) {
  const to = today();
  const from = addDays(to, -(days - 1));
  const metrics = await getDailyMetrics(from, to);
  if (metrics.size === 0) {
    return (
      <EmptyState title="No wearable data yet" action={<LinkButton href="/devices" variant="primary">Go to Devices</LinkButton>}>
        Import an Apple Health export or a CSV, or type in a few days by hand.
      </EmptyState>
    );
  }
  const dates = rangeDays(from, to).filter((d) => metrics.has(d));
  const series = (metric: string, map: (v: number) => number = (v) => v) => dates.map((d) => ({ x: d, y: metrics.get(d)![metric] != null ? map(metrics.get(d)![metric]) : null }));
  const has = (metric: string) => dates.some((d) => metrics.get(d)![metric] != null);
  const hours = (v: number) => Math.round((v / 60) * 100) / 100;

  // Headline figures: the average of the last 7 days that have a value.
  const avg7 = (metric: string) => {
    const vals = dates
      .slice(-7)
      .map((d) => metrics.get(d)![metric])
      .filter((v): v is number => v != null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const sleep = avg7("sleepMinutes");
  const hrv = avg7("hrv");
  const rhr = avg7("restingHr");
  const steps = avg7("steps");

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile label="Sleep" icon={<Moon size={15} aria-hidden />} color={SLEEP}>
          <Figure value={sleep != null ? fmtSleep(sleep) : "–"} />
          <p className="mt-2 text-[12px] text-faint">7-day average</p>
        </Tile>
        <Tile label="HRV" icon={<HeartPulse size={15} aria-hidden />} color={HEART}>
          <Figure value={hrv != null ? Math.round(hrv) : "–"} unit={hrv != null ? "ms" : undefined} />
          <p className="mt-2 text-[12px] text-faint">7-day average</p>
        </Tile>
        <Tile label="Resting HR" icon={<HeartPulse size={15} aria-hidden />} color={HEART}>
          <Figure value={rhr != null ? Math.round(rhr) : "–"} unit={rhr != null ? "bpm" : undefined} />
          <p className="mt-2 text-[12px] text-faint">7-day average</p>
        </Tile>
        <Tile label="Steps" icon={<Footprints size={15} aria-hidden />} color={ACTIVITY}>
          <Figure value={steps != null ? Math.round(steps).toLocaleString("en-AU") : "–"} />
          <p className="mt-2 text-[12px] text-faint">7-day average</p>
        </Tile>
      </div>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        {has("sleepMinutes") && (
          <Chart title="Sleep duration" color={SLEEP} icon={<Moon size={15} aria-hidden />}>
            {(h) => <LineChart height={h} unit=" h" digits={1} series={[{ name: "Total", color: SLEEP, points: series("sleepMinutes", hours) }]} />}
          </Chart>
        )}
        {(has("sleepDeepMinutes") || has("sleepRemMinutes")) && (
          <Chart title="Deep and REM sleep" color={SLEEP} icon={<Moon size={15} aria-hidden />}>
            {(h) => (
              <LineChart
                height={h}
                unit=" h"
                digits={1}
                series={[
                  ...(has("sleepDeepMinutes") ? [{ name: "Deep", color: BODY, points: series("sleepDeepMinutes", hours) }] : []),
                  ...(has("sleepRemMinutes") ? [{ name: "REM", color: STAGE, points: series("sleepRemMinutes", hours) }] : []),
                ]}
              />
            )}
          </Chart>
        )}
        {has("sleepScore") && (
          <Chart title="Sleep score" color={SLEEP}>
            {(h) => <LineChart height={h} digits={0} series={[{ name: "Score", color: SLEEP, points: series("sleepScore") }]} />}
          </Chart>
        )}
        {has("hrv") && (
          <Chart title="HRV" color={HEART} icon={<HeartPulse size={15} aria-hidden />}>
            {(h) => <LineChart height={h} unit=" ms" digits={0} series={[{ name: "HRV", color: HEART, points: series("hrv") }]} />}
          </Chart>
        )}
        {has("restingHr") && (
          <Chart title="Resting heart rate" color={HEART} icon={<HeartPulse size={15} aria-hidden />}>
            {(h) => <LineChart height={h} unit=" bpm" digits={0} series={[{ name: "Resting HR", color: HEART, points: series("restingHr") }]} />}
          </Chart>
        )}
        {has("spo2") && (
          <Chart title="SpO₂" color={BODY}>
            {(h) => <LineChart height={h} unit="%" digits={1} series={[{ name: "SpO₂", color: BODY, points: series("spo2") }]} />}
          </Chart>
        )}
        {has("skinTemp") && (
          <Chart title="Skin temperature" color={WARM} icon={<Thermometer size={15} aria-hidden />}>
            {(h) => <LineChart height={h} unit=" °C" digits={2} series={[{ name: "Skin temp", color: WARM, points: series("skinTemp") }]} />}
          </Chart>
        )}
        {has("respiratoryRate") && (
          <Chart title="Respiratory rate" color={BODY} icon={<Wind size={15} aria-hidden />}>
            {(h) => <LineChart height={h} unit=" br/min" digits={1} series={[{ name: "Respiratory rate", color: BODY, points: series("respiratoryRate") }]} />}
          </Chart>
        )}
        {has("strain") && (
          <Chart title="Strain" color={WARM}>
            {(h) => <LineChart height={h} digits={1} series={[{ name: "Strain", color: WARM, points: series("strain") }]} />}
          </Chart>
        )}
        {has("steps") && (
          <Chart title="Steps" color={ACTIVITY} icon={<Footprints size={15} aria-hidden />}>
            {(h) => <BarChart height={h} unit=" steps" color={ACTIVITY} data={dates.filter((d) => metrics.get(d)!.steps != null).map((d) => ({ x: d, y: metrics.get(d)!.steps }))} />}
          </Chart>
        )}
      </div>
    </div>
  );
}
