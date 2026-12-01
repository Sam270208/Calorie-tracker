// Energy units. Energy is stored in kcal everywhere (foods, log entries,
// targets, expenditure, active energy), because that is what devices record,
// what the nutrition maths and the AI estimates work in, and what is already
// saved. The app shows and accepts kilojoules, the unit Australian food labels
// and Apple Health on an Australian phone use: convert at the edges only.
export const KJ_PER_KCAL = 4.184;

export const kcalToKj = (kcal: number) => kcal * KJ_PER_KCAL;
export const kjToKcal = (kj: number) => kj / KJ_PER_KCAL;

/** A stored kcal value shown as whole kilojoules, e.g. 2000 → "8,368". */
export const fmtKj = (kcal: number) => Math.round(kcalToKj(kcal)).toLocaleString("en-AU");

/** Rewrites "200 kcal" in text saved before the switch to kJ, e.g. old target-history notes. */
export const kcalTextToKj = (text: string) =>
  text.replace(/(\d[\d,]*(?:\.\d+)?)\s*kcal\b/gi, (_, n: string) => `${fmtKj(Number(n.replace(/,/g, "")))} kJ`).replace(/\bCalories (come|go)\b/g, "Energy $1s");
