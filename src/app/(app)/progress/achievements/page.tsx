import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { AchievementList } from "@/components/progress/AchievementList";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getAchievements } from "@/lib/progress/achievementQueries";
import { getUserTimeZone, getUserToday } from "@/lib/time/server";
import { getUnits } from "@/lib/units/queries";

export const metadata: Metadata = { title: "Achievements" };

export default function AchievementsPage() {
  return (
    <div className="grid gap-5">
      <Link href="/progress" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Progress
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Achievements</h1>
      <Suspense fallback={<PageSkeleton hero={false} cards={4} />}>
        <AchievementsContent />
      </Suspense>
    </div>
  );
}

async function AchievementsContent() {
  const [{ supabase, userId }, today, timeZone] = await Promise.all([requireUser(), getUserToday(), getUserTimeZone()]);
  const [items, units] = await Promise.all([getAchievements(supabase, userId, today, timeZone), getUnits(supabase, userId)]);
  return (
    <>
      <AchievementList items={items} unit={units.weight} />
      <p className="text-center text-xs text-muted-foreground">Badges are worked out from your history, so editing or deleting a log updates them.</p>
    </>
  );
}
