// Dashboard cards I can show or hide. "today" is always on.
export const DASH_CARDS = [
  { id: "readiness", label: "Readiness today" },
  { id: "expenditure", label: "Estimated expenditure" },
  { id: "weight", label: "Trend weight" },
  { id: "balance", label: "Energy balance" },
  { id: "goal", label: "Goal progress" },
  { id: "habits", label: "Habits" },
  { id: "recovery", label: "Sleep and recovery" },
  { id: "training", label: "Training" },
  { id: "coach", label: "Coach" },
] as const;
