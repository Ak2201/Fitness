/** Model and request settings shared by every AI feature (kept free of the SDK so it's importable in tests). */
export const AI_MODEL = "claude-opus-5-5";
/** Server-side fallback: if the model declines for policy reasons, the API retries on a fallback model. */
export const AI_BETAS = ["server-side-fallback-2026-07-01"];

export const QUOTAS = {
  parse_food: { perHour: 30, perDay: 200 },
  coach: { perHour: 20, perDay: 100 },
  adaptive_explain: { perHour: 5, perDay: 10 },
  weekly_summary: { perHour: 5, perDay: 10 },
  workout_review: { perHour: 5, perDay: 20 },
} as const;
export type AiFeature = keyof typeof QUOTAS;

export function aiConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.ANTHROPIC_API_KEY && env.ANTHROPIC_API_KEY.trim().length > 10);
}

export const AI_NOT_CONFIGURED = "AI isn't set up yet. Add ANTHROPIC_API_KEY to the server environment to turn it on.";
export const AI_DECLINED = "The AI couldn't help with that one. Try rephrasing, or log it manually.";
export const AI_FAILED = "The AI service didn't respond. Please try again in a moment.";

/** "Ask coach about this workout" (Phase 16) has its own quota (allowed by migration 20261224000100). */
export const WORKOUT_REVIEW_QUOTA: AiFeature = "workout_review";
export const WORKOUT_REVIEW_LIMIT = "You've asked the coach a lot for now. Try again later.";
