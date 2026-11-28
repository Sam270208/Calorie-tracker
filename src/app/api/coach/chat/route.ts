import { NextResponse } from "next/server";
import { streamCoachReply, type ChatTurn } from "@/lib/ai/chat";
import { hasDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Ask the coach. Behind the password gate like every other route (see proxy.ts).
export async function POST(request: Request) {
  if (!hasDatabase()) return NextResponse.json({ error: "No database configured" }, { status: 503 });
  let turns: ChatTurn[];
  try {
    const body = (await request.json()) as { messages?: unknown };
    if (!Array.isArray(body.messages)) throw new Error("messages missing");
    turns = body.messages
      .filter((m): m is ChatTurn => Boolean(m) && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim().length > 0)
      .slice(-20) // keep the conversation, not the whole history, in each request
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    while (turns.length && turns[0].role !== "user") turns.shift(); // the API needs a user turn first
    if (turns.length === 0 || turns[turns.length - 1].role !== "user") throw new Error("no question");
  } catch {
    return NextResponse.json({ error: "Send { messages: [{ role, content }] } ending with a user message." }, { status: 400 });
  }
  const stream = await streamCoachReply(turns);
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
