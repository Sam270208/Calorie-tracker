// One place that talks to Claude. Server-only: the API key never leaves the server.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

// Claude Opus 5.5 by default. Set CLAUDE_MODEL to change it without a code change.
export const AI_MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

/** True once ANTHROPIC_API_KEY is set on the server. Every AI feature checks this first. */
export const hasAI = () => Boolean(process.env.ANTHROPIC_API_KEY) || mockMode();

// Local development only: AI_MOCK=1 returns canned answers so the screens can be
// built and tested without a key or any spend. Ignored in production.
export const mockMode = () => process.env.NODE_ENV !== "production" && process.env.AI_MOCK === "1";

let client: Anthropic | null = null;
export const anthropic = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 120_000 }));

/** A failure worth showing to me as-is (plain language, no stack traces). */
export class AIError extends Error {}

export type ImageInput = { mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string };

// Models that support the server-side refusal fallback.
export const supportsFallback = (model: string) => /^claude-(opus-5|fable-5-[12]|sonnet-5-5)/.test(model);

/**
 * Ask Claude for a reply that must match a schema.
 * `images` go first, then `prompt`. The stable `system` text is cached.
 */
export async function askStructured<S extends z.ZodType>(args: {
  system: string;
  prompt: string;
  images?: ImageInput[];
  schema: S;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  /** Which canned answer to use in mock mode. */
  mock?: "meal" | "coach" | "program";
}): Promise<z.infer<S>> {
  if (mockMode() && args.mock) {
    const { mockAnswer } = await import("./mock");
    await new Promise((r) => setTimeout(r, 900));
    return args.schema.parse(await mockAnswer(args.mock)) as z.infer<S>;
  }
  if (!hasAI()) throw new AIError("Claude is not connected yet. Add ANTHROPIC_API_KEY to the Vercel project to turn this on.");
  const { system, prompt, images = [], schema, effort = "medium", maxTokens = 16000 } = args;

  try {
    const response = await anthropic().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: maxTokens,
      ...(supportsFallback(AI_MODEL) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      output_config: { effort, format: betaZodOutputFormat(schema) },
      messages: [
        {
          role: "user",
          content: [
            ...images.map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.mediaType, data: img.data } })),
            { type: "text" as const, text: prompt },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") throw new AIError("Claude declined that request. Try a different photo or wording.");
    if (response.stop_reason === "max_tokens") throw new AIError("The answer was cut off. Try again with less input.");
    if (response.parsed_output == null) throw new AIError("Claude's answer could not be read. Please try again.");
    return response.parsed_output as z.infer<S>;
  } catch (e) {
    if (e instanceof AIError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new AIError("The Anthropic API key was rejected. Check ANTHROPIC_API_KEY in Vercel.");
    if (e instanceof Anthropic.PermissionDeniedError) throw new AIError("This API key is not allowed to use that model.");
    if (e instanceof Anthropic.RateLimitError) throw new AIError("Claude is rate limited right now. Try again in a minute.");
    if (e instanceof Anthropic.BadRequestError) throw new AIError(`Claude could not process that: ${e.message}`);
    if (e instanceof Anthropic.APIConnectionError) throw new AIError("Could not reach Claude. Check your connection and try again.");
    if (e instanceof Anthropic.APIError) throw new AIError(`Claude returned an error (${e.status ?? "unknown"}). Try again shortly.`);
    throw e;
  }
}

/** Turn an SDK error into a sentence worth showing. */
export function describeAIError(e: unknown): string {
  if (e instanceof AIError) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY in Vercel.";
  if (e instanceof Anthropic.PermissionDeniedError) return "This API key is not allowed to use that model.";
  if (e instanceof Anthropic.RateLimitError) return "Claude is rate limited right now. Try again in a minute.";
  if (e instanceof Anthropic.BadRequestError) return `Claude could not process that: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return "Could not reach Claude. Check your connection and try again.";
  if (e instanceof Anthropic.APIError) return `Claude returned an error (${e.status ?? "unknown"}). Try again shortly.`;
  return "Something went wrong. Please try again.";
}

/** Strip a data URL down to what the API needs, rejecting anything that is not an image. */
export function parseDataUrl(dataUrl: string): ImageInput {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new AIError("That file is not a supported image.");
  if (m[2].length > 5_500_000) throw new AIError("That image is too large. Try a smaller photo.");
  return { mediaType: m[1] as ImageInput["mediaType"], data: m[2] };
}
