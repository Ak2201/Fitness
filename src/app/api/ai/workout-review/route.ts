import type { NextRequest } from "next/server";
import { getAnthropic } from "@/lib/ai/client";
import { AI_BETAS, AI_DECLINED, AI_FAILED, AI_MODEL, AI_NOT_CONFIGURED, aiConfigured, WORKOUT_REVIEW_LIMIT, WORKOUT_REVIEW_QUOTA } from "@/lib/ai/config";
import { WORKOUT_REVIEW_SYSTEM } from "@/lib/ai/prompts";
import { recordUsage, takeQuota } from "@/lib/ai/quota";
import { buildReviewData, MAX_REVIEW_CHARS, workoutReviewMessage, workoutReviewRequestSchema } from "@/lib/ai/workoutReview";
import { getWorkoutReviewInput } from "@/lib/ai/workoutReviewData.server";
import { getApiUser } from "@/lib/auth/session";
import { json } from "@/lib/food/api";
import { logFailure } from "@/lib/log";

/**
 * POST { workoutId } → { text }. The server rebuilds the workout's numbers from the database (finished workouts the
 * user owns only, via RLS) and sends them in a delimited data block; the model only words them. Metered; logs carry
 * no prompt or reply text.
 */
export async function POST(request: NextRequest) {
  const user = await getApiUser();
  if (!user) return json({ error: "Sign in first." }, 401);
  if (!aiConfigured()) return json({ error: AI_NOT_CONFIGURED }, 503);

  const body = workoutReviewRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: "Pick a workout." }, 400);

  const input = await getWorkoutReviewInput(user.supabase, user.userId, body.data.workoutId);
  if (!input) return json({ error: "That workout isn't finished or has no sets yet." }, 404);

  const usageId = await takeQuota(user.supabase, WORKOUT_REVIEW_QUOTA);
  if (!usageId) return json({ error: WORKOUT_REVIEW_LIMIT }, 429);

  try {
    const res = await getAnthropic().beta.messages.create({
      model: AI_MODEL,
      max_tokens: 2000,
      betas: AI_BETAS,
      fallbacks: "default",
      output_config: { effort: "low" },
      system: WORKOUT_REVIEW_SYSTEM,
      messages: [{ role: "user", content: workoutReviewMessage(buildReviewData(input)) }],
    });
    await recordUsage(user.supabase, usageId, res.usage);
    if (res.stop_reason === "refusal") return json({ error: AI_DECLINED }, 422);
    const text = res.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("")
      .trim();
    if (!text) return json({ error: AI_FAILED }, 502);
    return json({ text: text.slice(0, MAX_REVIEW_CHARS) });
  } catch (e) {
    logFailure("ai/workout-review", "create", e);
    return json({ error: AI_FAILED }, 502);
  }
}
