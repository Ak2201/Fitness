"use server";

import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { getAnthropic } from "@/lib/ai/client";
import { AI_BETAS, AI_MODEL, AI_NOT_CONFIGURED, aiConfigured } from "@/lib/ai/config";
import { WEEKLY_SUMMARY_SYSTEM } from "@/lib/ai/prompts";
import { recordUsage, takeQuota } from "@/lib/ai/quota";
import { requireUser } from "@/lib/auth/session";
import { addDays } from "@/lib/nutrition";
import { mondayOf } from "@/lib/progress/weekly";
import { getWeekSummary } from "@/lib/progress/weekly.server";
import { getUserToday } from "@/lib/time/server";

export type ExplainResult = { ok: true; text: string } | { ok: false; error: string };

/**
 * "Explain my week": recomputes the week's numbers on the server (never trusting the browser),
 * then asks the model to put them into words. Metered; logs counts only.
 */
export async function explainWeek(input: unknown): Promise<ExplainResult> {
  const today = await getUserToday();
  const parsed = z
    .object({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
    .refine((v) => v.weekStart === mondayOf(v.weekStart) && v.weekStart <= today && v.weekStart >= addDays(today, -371))
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Pick a week from the last year." };
  if (!aiConfigured()) return { ok: false, error: AI_NOT_CONFIGURED };

  const { supabase, userId } = await requireUser();
  const week = await getWeekSummary(supabase, userId, parsed.data.weekStart, today);
  if (!week) return { ok: false, error: "Set up your plan first." };
  const usageId = await takeQuota(supabase, "weekly_summary");
  if (!usageId) return { ok: false, error: "You've used the weekly summary a lot today. Try again tomorrow." };

  try {
    const res = await getAnthropic().beta.messages.create({
      model: AI_MODEL,
      max_tokens: 2000,
      betas: AI_BETAS,
      fallbacks: "default",
      output_config: { effort: "low" },
      system: WEEKLY_SUMMARY_SYSTEM,
      messages: [{ role: "user", content: `<user_data>\n${JSON.stringify({ goal: week.goal, ...week.summary })}\n</user_data>\n\nWrite my weekly check-in.` }],
    });
    await recordUsage(supabase, usageId, res.usage);
    if (res.stop_reason === "refusal") return { ok: false, error: "The AI couldn't write a summary this time." };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    return text ? { ok: true, text: text.slice(0, 1500) } : { ok: false, error: "The AI didn't return a summary." };
  } catch (e) {
    console.error("[weekly] explain failed", e instanceof Anthropic.APIError ? e.status : "unknown");
    return { ok: false, error: "The AI service didn't respond. Please try again in a moment." };
  }
}
