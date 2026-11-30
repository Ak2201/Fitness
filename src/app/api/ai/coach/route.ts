import Anthropic from "@anthropic-ai/sdk";
import type { NextRequest } from "next/server";
import { getAnthropic } from "@/lib/ai/client";
import { buildCoachContext, coachRequestSchema, trimHistory } from "@/lib/ai/coachContext";
import { gatherCoachData } from "@/lib/ai/coachData";
import { AI_BETAS, AI_DECLINED, AI_FAILED, AI_MODEL, AI_NOT_CONFIGURED, aiConfigured } from "@/lib/ai/config";
import { COACH_SYSTEM } from "@/lib/ai/prompts";
import { recordUsage, takeQuota } from "@/lib/ai/quota";
import { getApiUser } from "@/lib/auth/session";
import { json } from "@/lib/food/api";
import { getUserToday } from "@/lib/time/server";

/**
 * POST { messages } → streamed plain-text reply. The user's own data is attached to the latest
 * message as a delimited data block; the fixed system prompt comes first so it can be cached.
 */
export async function POST(request: NextRequest) {
  const user = await getApiUser();
  if (!user) return json({ error: "Sign in first." }, 401);
  if (!aiConfigured()) return json({ error: AI_NOT_CONFIGURED }, 503);

  const body = coachRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: body.error.issues[0].message }, 400);

  const usageId = await takeQuota(user.supabase, "coach");
  if (!usageId) return json({ error: "You've reached the coach's message limit for now. Try again later." }, 429);

  const history = trimHistory(body.data.messages);
  const last = history[history.length - 1];
  const context = buildCoachContext(await gatherCoachData(user.supabase, user.userId, await getUserToday()));
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.slice(0, -1).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: `${context}\n\n${last.content}` },
  ];

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const s = getAnthropic().beta.messages.stream({
          model: AI_MODEL,
          max_tokens: 8000,
          betas: AI_BETAS,
          fallbacks: "default",
          output_config: { effort: "medium" },
          system: [{ type: "text", text: COACH_SYSTEM, cache_control: { type: "ephemeral" } }],
          messages,
        });
        for await (const event of s) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await s.finalMessage();
        await recordUsage(user.supabase, usageId, final.usage);
        if (final.stop_reason === "refusal") controller.enqueue(encoder.encode(`\n\n${AI_DECLINED}`));
      } catch (e) {
        console.error("[ai/coach] failed", e instanceof Anthropic.APIError ? e.status : e instanceof Error ? e.name : "unknown");
        controller.enqueue(encoder.encode(`\n\n${AI_FAILED}`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
