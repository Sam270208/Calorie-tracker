// Ask the coach: a conversation about my own data. Read-only: it answers and
// explains, it does not change the plan (the weekly review does that, with my say-so).
import type Anthropic from "@anthropic-ai/sdk";
import { syncPlan } from "@/lib/planner-data";
import { getMorningCheck } from "@/lib/readiness-check";
import { AI_MODEL, AIError, anthropic, describeAIError, hasAI, mockMode, supportsFallback } from "./client";
import { buildCoachContext } from "./coach";

export type ChatTurn = { role: "user" | "assistant"; content: string };

const SYSTEM = `You are the coach inside one person's private fitness app, answering their questions in a chat.

You are given a JSON snapshot of their own data: profile and goal, calorie and macro targets, daily nutrition, weight trend, sleep and recovery metrics, today's readiness check, their active training program, recent workout sessions, and this week's planner. Answer from that data.

How to answer:
- Lead with the answer. Two to six sentences is usually right. Go longer only when they ask for detail or a plan.
- Be specific: quote the numbers and dates from their data that support what you say.
- If the data does not show something, say so plainly and say what would be needed. Never invent sessions, weights, meals or measurements.
- Give a clear recommendation when they ask what to do. Explain the reason in a sentence.
- You cannot change anything in the app from this chat. For a new plan for the week or changes to the program, tell them to use "Review my week" on the Coach page, which proposes changes they can accept.
- Energy units: they read energy in kilojoules (kJ), like Australian food labels. Energy numbers in the snapshot are in kcal: whenever you mention one, convert it to kJ (multiply by 4.184, round sensibly) and write "kJ". Never write kcal or calories.
- Weights are progressed automatically by the app's rules, and energy targets come from the app's own expenditure estimate. You can explain both, but do not hand out different targets.

Tone and safety:
- Plain, direct and warm, like a knowledgeable training partner. Australian spelling. No hype and no filler.
- Never shame. A missed session or a big eating day is just information.
- You are not a doctor. Do not diagnose. For pain, injury, illness, disordered-eating concerns or anything medical, say it is worth seeing a professional, and keep your training advice conservative.
- Write plain text with no markdown formatting: no asterisks, hashes or tables. Use short paragraphs. A simple dash list is fine when listing a few items.`;

const MOCK_REPLY =
  "Your bench has moved from 60 kg to 61.5 kg for 10 reps over your last two upper sessions, so it is not stalled, just early.\n\nThe bigger lever this week is protein: you averaged about 118 g against a 131 g target on logged days. Getting that last 10 to 15 g in most days will help more than changing the lift.";

/** Stream the coach's reply as plain text chunks. Errors arrive as a final "\u0000ERR:" line. */
export async function streamCoachReply(history: ChatTurn[]): Promise<ReadableStream<Uint8Array>> {
  const encoder = new TextEncoder();
  const fail = (message: string) => encoder.encode(`\u0000ERR:${message}`);

  if (!hasAI()) {
    return new ReadableStream({
      start(c) {
        c.enqueue(fail("Claude is not connected yet. Add ANTHROPIC_API_KEY to the Vercel project to turn this on."));
        c.close();
      },
    });
  }

  if (mockMode()) {
    return new ReadableStream({
      async start(c) {
        for (const word of MOCK_REPLY.split(/(?<= )/)) {
          c.enqueue(encoder.encode(word));
          await new Promise((r) => setTimeout(r, 25));
        }
        c.close();
      },
    });
  }

  const plan = await syncPlan();
  const [context, check] = await Promise.all([buildCoachContext(plan), getMorningCheck(plan.day)]);
  const snapshot = { ...context, readinessToday: { level: check.level, score: check.score, notes: check.reasons } };
  const messages: Anthropic.Beta.BetaMessageParam[] = history.map((t) => ({ role: t.role, content: t.content }));

  return new ReadableStream({
    async start(controller) {
      try {
        const stream = anthropic().beta.messages.stream({
          model: AI_MODEL,
          max_tokens: 4000,
          ...(supportsFallback(AI_MODEL) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
          output_config: { effort: "low" }, // chat should feel quick
          system: [
            { type: "text", text: SYSTEM },
            // The snapshot is the same for every question in a sitting, so follow-ups read it from cache.
            { type: "text", text: `<snapshot>\n${JSON.stringify(snapshot)}\n</snapshot>`, cache_control: { type: "ephemeral" } },
          ],
          messages,
        });
        stream.on("text", (delta) => controller.enqueue(encoder.encode(delta)));
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") throw new AIError("Claude declined to answer that one. Try asking it another way.");
      } catch (e) {
        if (!(e instanceof AIError)) console.error(e);
        controller.enqueue(fail(describeAIError(e)));
      } finally {
        controller.close();
      }
    },
  });
}
