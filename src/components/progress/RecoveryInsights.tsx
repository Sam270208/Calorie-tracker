import { LineChart, BarChart } from "@/components/charts";
import { Card, EmptyState, LinkButton } from "@/components/ui";
import { addDays, rangeDays, today } from "@/lib/dates";
import { getDailyMetrics } from "@/lib/wearables/read";

/** Sleep and recovery trends from wearable data (imported, synced or typed in). */
export async function RecoveryInsights({ days = 90 }: { days?: number }) {
  const to = today();
  const from = addDays(to, -(days - 1));
  const metrics = await getDailyMetrics(from, to);
  if (metrics.size === 0) {
    return (
      <EmptyState title="No wearable data yet" action={<LinkButton href="/devices">Go to Devices</LinkButton>}>
        Import an Apple Health export or a CSV, or type in a few days by hand, and sleep and recovery trends appear here.
      </EmptyState>
    );
  }
  const dates = rangeDays(from, to).filter((d) => metrics.has(d));
  const series = (metric: string, map: (v: number) => number = (v) => v) => dates.map((d) => ({ x: d, y: metrics.get(d)![metric] != null ? map(metrics.get(d)![metric]) : null }));
  const has = (metric: string) => dates.some((d) => metrics.get(d)![metric] != null);
  const hours = (v: number) => Math.round((v / 60) * 100) / 100;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {has("sleepMinutes") && (
        <Card title="Sleep duration" className="lg:col-span-2">
          <LineChart
            unit=" h"
            digits={1}
            zeroBased
            series={[
              { name: "Total", color: "#a5b4fc", points: series("sleepMinutes", hours) },
              ...(has("sleepDeepMinutes") ? [{ name: "Deep", color: "#7dd3fc", points: series("sleepDeepMinutes", hours) }] : []),
              ...(has("sleepRemMinutes") ? [{ name: "REM", color: "#f9a8d4", points: series("sleepRemMinutes", hours) }] : []),
            ]}
          />
        </Card>
      )}
      {has("sleepScore") && (
        <Card title="Sleep score">
          <LineChart digits={0} series={[{ name: "Score", color: "#a5b4fc", points: series("sleepScore") }]} />
        </Card>
      )}
      {has("hrv") && (
        <Card title="HRV">
          <LineChart unit=" ms" digits={0} series={[{ name: "HRV", color: "#a7f3d0", points: series("hrv") }]} />
        </Card>
      )}
      {has("restingHr") && (
        <Card title="Resting heart rate">
          <LineChart unit=" bpm" digits={0} series={[{ name: "Resting HR", color: "#fda4af", points: series("restingHr") }]} />
        </Card>
      )}
      {has("spo2") && (
        <Card title="SpO₂">
          <LineChart unit="%" digits={1} series={[{ name: "SpO₂", color: "#7dd3fc", points: series("spo2") }]} />
        </Card>
      )}
      {has("skinTemp") && (
        <Card title="Skin temperature">
          <LineChart unit=" °C" digits={2} series={[{ name: "Skin temp", color: "#fbbf4d", points: series("skinTemp") }]} />
        </Card>
      )}
      {has("respiratoryRate") && (
        <Card title="Respiratory rate">
          <LineChart unit=" br/min" digits={1} series={[{ name: "Respiratory rate", color: "#c4b5fd", points: series("respiratoryRate") }]} />
        </Card>
      )}
      {has("strain") && (
        <Card title="Strain">
          <LineChart digits={1} series={[{ name: "Strain", color: "#fbbf4d", points: series("strain") }]} />
        </Card>
      )}
      {has("steps") && (
        <Card title="Steps" className="lg:col-span-2">
          <BarChart unit=" steps" color="#7dd3fc" data={dates.filter((d) => metrics.get(d)!.steps != null).map((d) => ({ x: d, y: metrics.get(d)!.steps }))} />
        </Card>
      )}
    </div>
  );
}
