import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { BUILTIN_FOODS } from "@/lib/food/builtinData";
import type { Meal } from "@/lib/food/nutrition";
import { getRecentAndFrequent } from "@/lib/food/queries";
import type { RecentFood } from "@/lib/food/recent";
import { gapCandidates, slotForHour, suggestGapFoods } from "@/lib/food/suggest";
import { logFailure } from "@/lib/log";
import { getUserTimeZone } from "@/lib/time/server";
import { GapIdeasCard } from "./GapIdeasCard";

interface Props {
  date: string;
  today: string;
  /** Same numbers the rings show: target − eaten. */
  kcalLeft: number;
  proteinLeft: number;
  /** The day's meal budgets (null without a plan). */
  budgets: Record<Meal, number> | null;
}

/** "Close the gap" food ideas for today. Server-only, so the built-in list never ships to the browser. */
export function GapIdeas(props: Props) {
  // Ideas are about what to eat next, so they only show for today.
  if (props.date !== props.today) return null;
  return (
    <Suspense fallback={null}>
      <GapIdeasLoader {...props} />
    </Suspense>
  );
}

function hourIn(timeZone: string | undefined): number {
  const h = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date());
  return Number(h) % 24;
}

async function GapIdeasLoader({ date, kcalLeft, proteinLeft, budgets }: Props) {
  const { supabase } = await requireUser();
  const [timeZone, frequent] = await Promise.all([
    getUserTimeZone(),
    getRecentAndFrequent(supabase).then(
      (r) => r.frequent,
      (e: unknown): RecentFood[] => {
        logFailure("food", "gap ideas frequent foods", e);
        return [];
      },
    ),
  ]);
  const meal = slotForHour(hourIn(timeZone));
  const result = suggestGapFoods({
    kcalLeft,
    proteinLeft,
    slotBudget: budgets ? budgets[meal] : null,
    candidates: gapCandidates(frequent, BUILTIN_FOODS),
  });
  return <GapIdeasCard result={result} meal={meal} date={date} />;
}
