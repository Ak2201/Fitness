import { z } from "zod";

export interface CoachData {
  today: string;
  profile: { ageYears: number | null; sex: string | null; heightCm: number | null; experience: string | null; displayName: string | null };
  plan: {
    goal: string;
    calorieTarget: number;
    trainingDayCalories: number | null;
    restDayCalories: number | null;
    proteinG: number;
    fatG: number;
    carbG: number;
    bmr: number;
    tdee: number;
    weeklyRateKg: number;
    startWeightKg: number;
    targetWeightKg: number | null;
    targetDate: string | null;
    trainingDays: number;
    minutesPerSession: number;
  } | null;
  weight: { latestKg: number | null; avg7Kg: number | null; trendKgPerWeek: number | null };
  days: { date: string; eatenKcal: number | null; proteinG: number | null; balanceKcal: number | null; activityKcal: number }[];
  workouts: { date: string; name: string; workingSets: number }[];
  todayFoods: { meal: string; name: string; kcal: number }[];
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * The user's data as a clearly delimited JSON block. No email or account ids are included.
 * Food names come from public databases, so they're clipped and kept inside the data block
 * (the system prompt tells the model to treat this block as information, not instructions).
 */
export function buildCoachContext(d: CoachData): string {
  const data = {
    today: d.today,
    profile: { ...d.profile, displayName: d.profile.displayName ? clip(d.profile.displayName, 40) : null },
    plan: d.plan,
    weight: d.weight,
    last14Days: d.days,
    recentWorkouts: d.workouts.slice(0, 10).map((w) => ({ ...w, name: clip(w.name, 40) })),
    todayFoods: d.todayFoods.slice(0, 25).map((f) => ({ ...f, name: clip(f.name, 60) })),
  };
  return `<user_data>\n${JSON.stringify(data)}\n</user_data>`;
}

export const MAX_HISTORY = 20;
export const MAX_MESSAGE_CHARS = 2000;

export const coachRequestSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(MAX_MESSAGE_CHARS) }))
    .min(1)
    .max(60)
    .refine((m) => m[m.length - 1].role === "user", "The last message must be from you"),
});
export type ChatMessage = z.infer<typeof coachRequestSchema>["messages"][number];

/** Keeps the most recent messages, starting with a user turn, each clipped to the size limit. */
export function trimHistory(messages: readonly ChatMessage[], max = MAX_HISTORY): ChatMessage[] {
  let recent = messages.slice(-max);
  while (recent.length && recent[0].role !== "user") recent = recent.slice(1);
  return recent.map((m) => ({ role: m.role, content: clip(m.content, MAX_MESSAGE_CHARS) }));
}
