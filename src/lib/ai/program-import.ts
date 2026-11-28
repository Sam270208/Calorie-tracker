// Build a program from screenshots (or a typed description) of the plan I already follow.
import { z } from "zod";
import { askStructured, type ImageInput } from "./client";
import { ExerciseSpec } from "./coach";

export const ImportedProgram = z.object({
  found: z.boolean().describe("false if no workout plan could be read from the input"),
  name: z.string().describe("Short program name, e.g. 'Upper / Lower, 4 days'"),
  goal: z.enum(["strength", "hypertrophy"]),
  days: z.array(
    z.object({
      name: z.string().describe("Day name, e.g. 'Push' or 'Upper A'"),
      exercises: z.array(
        z.object({
          exercise: ExerciseSpec,
          sets: z.number(),
          repMin: z.number(),
          repMax: z.number(),
          targetRir: z.number().describe("Reps in reserve. Use 2 for compounds and 1 for accessories when the plan does not say."),
          restSeconds: z.number().describe("Use 150 for heavy compounds and 75 to 90 for accessories when the plan does not say."),
          weightKg: z.number().nullable().describe("Working weight in kg if the plan shows one, otherwise null"),
          notes: z.string().describe("Any cue or instruction written next to the exercise, or an empty string"),
        }),
      ),
    }),
  ),
  notes: z.string().describe("Anything that was unclear or assumed, in one or two sentences. Empty if nothing."),
});
export type ImportedProgram = z.infer<typeof ImportedProgram>;

const SYSTEM = `You turn screenshots or a description of someone's existing workout plan into a structured program for their training app.

Read every image carefully and transcribe the plan faithfully: the same days, in the same order, with the same exercises, sets and reps. Do not improve, rebalance or add to the plan. This is their current routine and the app will evolve it gradually later.

Rules:
- One entry per training day, in the order shown. If the same day appears in several screenshots, merge it rather than duplicating it.
- Use standard exercise names. When an exercise matches one in the provided library list (same lift, perhaps worded differently), use the library's exact name.
- A single rep number like "3 x 10" becomes repMin 10 and repMax 10. A range like "8-12" becomes 8 and 12. "AMRAP" or "to failure" becomes repMin 8, repMax 15, targetRir 0.
- Convert pounds to kilograms (divide by 2.2046, round to the nearest 0.5).
- Classify each exercise: primary muscle group, equipment, movement pattern, compound or not, unilateral or not.
- Supersets and circuits: list the exercises in order and mention the pairing in notes.
- Skip warm-ups, stretching and cardio unless it is the main content of a day.
- If the input contains no readable workout plan, set found to false and return no days.`;

export async function importProgram(input: { images: ImageInput[]; note?: string; library: string[] }): Promise<ImportedProgram> {
  return askStructured({
    system: SYSTEM,
    images: input.images,
    prompt: `${input.note?.trim() ? `My notes: ${input.note.trim()}\n\n` : ""}Exercise library (reuse these exact names where the same lift appears):\n${input.library.join(", ")}\n\nTranscribe my current plan.`,
    schema: ImportedProgram,
    mock: "program",
    effort: "medium",
    maxTokens: 16000,
  });
}
