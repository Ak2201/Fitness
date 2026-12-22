import { requireUser } from "@/lib/auth/session";
import { getDailyScore } from "@/lib/progress/dailyScoreQueries";
import { getUserToday } from "@/lib/time/server";
import { DailyScoreCard } from "./DailyScoreCard";

/** Server wrapper for Today: loads today's rows and shows the score card. */
export async function DailyScoreSection() {
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const score = await getDailyScore(supabase, userId, today);
  return <DailyScoreCard score={score} />;
}
