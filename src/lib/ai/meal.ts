// Photo / text food logging: Claude estimates what is on the plate.
import { z } from "zod";
import { KJ_PER_KCAL } from "../energy";
import { askStructured, type ImageInput } from "./client";

// What Claude returns: per-100 g reference values and an estimated weight for each
// item. Claude is good at recalling per-100 g values (and copying them off a label)
// and less reliable at arithmetic, so the totals are worked out in code below.
const MealGuess = z.object({
  isFood: z.boolean().describe("false if the photo or text does not show or describe food or drink"),
  title: z.string().describe("Short name for the whole meal, e.g. 'Chicken burrito bowl'"),
  items: z.array(
    z.object({
      name: z.string().describe("Plain food name, specific enough to log, e.g. 'Grilled chicken thigh'"),
      grams: z.number().describe("Estimated edible weight eaten, in grams (millilitres for drinks). Not including bones, shells, peel or pits."),
      energyPer100g: z.number().describe("Energy per 100 g (or 100 ml) of this food as eaten, in the unit given by energyUnit"),
      energyUnit: z.enum(["kJ", "kcal"]).describe("The unit of energyPer100g. Use kJ when copying an Australian label or Australian food composition data."),
      proteinPer100g: z.number().describe("Protein in grams per 100 g"),
      carbsPer100g: z.number().describe("Available carbohydrate in grams per 100 g"),
      fatPer100g: z.number().describe("Fat in grams per 100 g"),
      alcoholPer100g: z.number().describe("Alcohol in grams per 100 g; 0 for anything that is not an alcoholic drink"),
      confidence: z.enum(["high", "medium", "low"]),
    }),
  ),
  assumptions: z.string().describe("One or two short sentences on what was assumed: portion size cues, cooking fat, hidden ingredients"),
});
type MealGuess = z.infer<typeof MealGuess>;

/** What the app works with: totals for the estimated amount of each item. Energy in kcal. */
export type MealEstimate = {
  isFood: boolean;
  title: string;
  items: { name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; confidence: "high" | "medium" | "low" }[];
  assumptions: string;
};

const SYSTEM = `You estimate the nutrition of meals for one person's private food log in Australia.

You are given a photo of a meal, a short text description, or both. Identify each distinct food or drink. For each one, give the weight eaten and its nutrition per 100 g. The app multiplies them out, so do not calculate totals yourself.

Per-100 g values:
- Use the values for the food as eaten (cooked, drained, with skin or not as served). Prefer Australian food composition data (AUSNUT / the Australian Food Composition Database); otherwise use USDA FoodData Central. Use the values you actually know for that food rather than a generic one.
- Read any visible packaging, labels or menu text and copy the stated per-100 g values when they are legible. Australian labels give energy in kJ: copy it as kJ (set energyUnit to "kJ"); do not convert it.
- Carbohydrate is available carbohydrate (as on Australian labels), not including fibre.
- Values must be internally consistent: energy should be close to 4 x protein + 4 x carbs + 9 x fat + 7 x alcohol kcal (17, 17, 37 and 29 kJ per gram).

Portions (this is where most error comes from, so work it out carefully):
- Use visible scale cues (plate and bowl size, cutlery, hands, packaging) to judge portions. A standard dinner plate is about 27 cm across.
- Australian measures: 1 cup = 250 ml, 1 tablespoon = 20 ml, 1 teaspoon = 5 ml. Convert volume to grams using the food's density, e.g. honey or syrup about 1.4 g per ml, oil about 0.92, peanut butter about 1.1 (1 tablespoon about 20 g), milk about 1.03, cooked rice about 0.8, flour about 0.55.
- Typical edible weights: medium banana, peeled, about 120 g (large about 140 g); medium apple about 150 g; large egg without shell about 50 g, so 3 eggs is about 150 g; slice of sandwich bread about 35 g; a medium potato about 170 g.
- Weight is the part eaten: no bones, shells, peel, pits or packaging.
- If the user's note gives an amount, a count, a size or a brand, trust it over what you see, and use the standard weight for that size rather than a larger one.

Other rules:
- Count cooking fats, dressings and sauces that are clearly present. Do not invent hidden ingredients you cannot see or infer.
- Split a mixed dish into its main components when that makes the estimate more accurate (for example rice, chicken and sauce), but keep it to at most 8 items.
- Australian context: prefer Australian product names and typical Australian serving sizes when a food is ambiguous.
- Set confidence to "low" when the portion or the identity of the food is a guess.
- The person reads energy in kilojoules. If the assumptions mention an energy number, write it in kJ, never kcal or calories.

If the input does not show or describe food or drink, set isFood to false and return an empty items list.
Round grams to the nearest 5. Be realistic rather than cautious: this feeds an energy-balance calculation, so systematic under- or over-estimation hurts.`;

const r1 = (n: number) => Math.round(n * 10) / 10;
const pos = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

/**
 * Turns per-100 g values into totals for the portion, in kcal.
 * If an item's stated energy disagrees with its own macros by more than a quarter,
 * something is off (a misread label, a mixed-up unit), so it is marked as a rough guess.
 */
export function totalsFromGuess(guess: MealGuess): MealEstimate {
  return {
    isFood: guess.isFood,
    title: guess.title,
    assumptions: guess.assumptions,
    items: guess.items.map((i) => {
      const grams = pos(i.grams);
      const k = grams / 100;
      const protein = pos(i.proteinPer100g);
      const carbs = pos(i.carbsPer100g);
      const fat = pos(i.fatPer100g);
      const alcohol = pos(i.alcoholPer100g);
      const stated = i.energyUnit === "kJ" ? pos(i.energyPer100g) / KJ_PER_KCAL : pos(i.energyPer100g);
      const fromMacros = 4 * protein + 4 * carbs + 9 * fat + 7 * alcohol;
      // No energy given but macros are: work it out from the macros.
      const per100 = stated > 0 ? stated : fromMacros;
      const mismatch = stated > 0 && Math.abs(stated - fromMacros) > Math.max(15, 0.25 * Math.max(stated, fromMacros));
      return {
        name: i.name,
        grams: Math.round(grams),
        kcal: r1(per100 * k),
        protein: r1(protein * k),
        carbs: r1(carbs * k),
        fat: r1(fat * k),
        confidence: mismatch ? "low" : i.confidence,
      };
    }),
  };
}

export async function estimateMeal(input: { image?: ImageInput; note?: string }): Promise<MealEstimate> {
  const note = input.note?.trim();
  const guess = await askStructured({
    system: SYSTEM,
    images: input.image ? [input.image] : [],
    prompt: note ? `My note about this meal: ${note}` : "Estimate this meal.",
    schema: MealGuess,
    mock: "meal",
    effort: "medium", // portion sizes need some care; accuracy matters more than a second or two
    maxTokens: 8000,
  });
  return totalsFromGuess(guess);
}

/** Which meal a clock time belongs to (local time, "HH:MM"). */
export function mealForTime(hhmm: string): "breakfast" | "lunch" | "dinner" | "snacks" {
  const [h, m] = hhmm.split(":").map(Number);
  const t = h * 60 + m;
  if (t >= 4 * 60 && t < 10 * 60 + 30) return "breakfast";
  if (t >= 11 * 60 + 30 && t < 14 * 60 + 30) return "lunch";
  if (t >= 17 * 60 + 30 && t < 21 * 60 + 30) return "dinner";
  return "snacks";
}
