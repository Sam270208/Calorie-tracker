// Photo / text food logging: Claude estimates what is on the plate.
import { z } from "zod";
import { askStructured, type ImageInput } from "./client";

export const MealEstimate = z.object({
  isFood: z.boolean().describe("false if the photo or text does not show or describe food or drink"),
  title: z.string().describe("Short name for the whole meal, e.g. 'Chicken burrito bowl'"),
  items: z.array(
    z.object({
      name: z.string().describe("Plain food name, specific enough to log, e.g. 'Grilled chicken thigh'"),
      grams: z.number().describe("Estimated edible weight in grams (millilitres for drinks)"),
      kcal: z.number().describe("Energy in kcal (kilocalories) for that amount. The app converts it to kJ for display."),
      protein: z.number().describe("Protein in grams for that amount"),
      carbs: z.number().describe("Carbohydrate in grams for that amount"),
      fat: z.number().describe("Fat in grams for that amount"),
      confidence: z.enum(["high", "medium", "low"]),
    }),
  ),
  assumptions: z.string().describe("One or two short sentences on what was assumed: portion size cues, cooking fat, hidden ingredients"),
});
export type MealEstimate = z.infer<typeof MealEstimate>;

const SYSTEM = `You estimate the nutrition of meals for one person's private food log.

You are given a photo of a meal, a short text description, or both. Identify each distinct food or drink and estimate its weight and its calories, protein, carbohydrate and fat for that weight.

How to estimate well:
- Use visible scale cues (plate and bowl size, cutlery, hands, packaging) to judge portions. A standard dinner plate is about 27 cm across.
- Read any visible packaging, labels or menu text and use the stated values when they are legible. Australian labels give energy in kJ: divide by 4.184 for the kcal field.
- The person reads energy in kilojoules. If the assumptions mention an energy number, write it in kJ, never kcal or calories.
- Count cooking fats, dressings and sauces that are clearly present. Do not invent hidden ingredients you cannot see or infer.
- Split a mixed dish into its main components when that makes the estimate more accurate (for example rice, chicken and sauce), but keep it to at most 8 items.
- Values must be internally consistent: calories should be close to 4 x protein + 4 x carbs + 9 x fat (alcohol aside).
- Australian context: prefer Australian product names and typical Australian serving sizes when a food is ambiguous.
- If the user's note gives an amount or a brand, trust it over what you see.
- Set confidence to "low" when the portion or the identity of the food is a guess.

If the input does not show or describe food or drink, set isFood to false and return an empty items list.
Round grams to the nearest 5 and macros to one decimal place. Be realistic rather than cautious: this feeds an energy-balance calculation, so systematic under- or over-estimation hurts.`;

export async function estimateMeal(input: { image?: ImageInput; note?: string }): Promise<MealEstimate> {
  const note = input.note?.trim();
  return askStructured({
    system: SYSTEM,
    images: input.image ? [input.image] : [],
    prompt: note ? `My note about this meal: ${note}` : "Estimate this meal.",
    schema: MealEstimate,
    mock: "meal",
    effort: "low", // quick turnaround matters more than deep reasoning here
    maxTokens: 4000,
  });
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
