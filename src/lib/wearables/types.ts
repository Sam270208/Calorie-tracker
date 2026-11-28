// The one contract every wearable integration implements. The rest of the app
// only talks to this interface (via the registry), so wiring up a real API
// later means filling in a single adapter file.

export type ProviderKind = "file" | "api" | "manual";

export type ConnectResult = { ok: boolean; message: string };

export type SyncResult = {
  ok: boolean;
  /** false when this provider has nothing it can pull automatically (file import, stubs). */
  attempted: boolean;
  message: string;
  metricsWritten?: number;
};

export type ApiState =
  | { state: "none"; note: string } // no API exists for this device
  | { state: "waiting"; note: string } // API promised, no access yet
  | { state: "not_configured"; note: string } // API exists, credentials absent
  | { state: "live"; note: string };

export interface WearableProvider {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly kind: ProviderKind;
  /** Whether data for this provider can arrive through the file import flow. */
  readonly fileImport: boolean;
  readonly api: ApiState;
  /** NAME of the server-side env var that would hold this provider's secret. Never the secret. */
  readonly credentialsEnv?: string;

  connect(): Promise<ConnectResult>;
  sync(): Promise<SyncResult>;
  disconnect(): Promise<void>;
  /** Normalised metric ids this provider can supply. */
  listMetrics(): string[];
  lastSyncAt(): Promise<Date | null>;
}

// ── Shapes shared by the browser-side parsers and the import server action ──

export type MetricRow = { provider: string; date: string; metric: string; value: number; unit: string };
export type WeightRow = { date: string; weightKg: number };
export type WorkoutRow = {
  provider: string;
  date: string;
  startAt: string;
  type: string;
  durationMinutes: number;
  calories: number | null;
  avgHr: number | null;
};

export type ParsedImport = {
  metrics: MetricRow[];
  weights: WeightRow[];
  workouts: WorkoutRow[];
};

export const METRIC_UNITS: Record<string, string> = {
  steps: "steps",
  activeKcal: "kcal",
  strain: "",
  sleepMinutes: "min",
  sleepScore: "",
  sleepDeepMinutes: "min",
  sleepRemMinutes: "min",
  restingHr: "bpm",
  hrv: "ms",
  spo2: "%",
  skinTemp: "°C",
  respiratoryRate: "br/min",
};

export const FILE_PROVIDER_IDS = ["apple_health", "hume", "luna"];
