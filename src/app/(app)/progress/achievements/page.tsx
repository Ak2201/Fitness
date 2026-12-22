import type { Metadata } from "next";
import { Suspense } from "react";
import { AchievementList } from "@/components/progress/AchievementList";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getAchievements } from "@/lib/progress/achievementQueries";
import { getUserTimeZone, getUserToday } from "@/lib/time/server";
import { getUnits } from "@/lib/units/queries";

export const metadata: Metadata = { title: "Achievements" };

export default function AchievementsPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Achievements" back={{ href: "/progress", label: "Progress" }} />
      <Suspense fallback={<PageSkeleton variant="list" />}>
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
      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">Badges are worked out from your history, so editing or deleting a log updates them.</p>
    </>
  );
}
