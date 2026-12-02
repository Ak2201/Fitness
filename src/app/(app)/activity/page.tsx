import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, HeartPulse } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ActivityList } from "@/components/activity/ActivityList";
import { AddActivityForm } from "@/components/activity/AddActivityForm";
import { HealthSyncCard } from "@/components/health/HealthSyncCard";
import { getHealthSyncStatus, getLatestWeightKg, getRecentActivities } from "@/lib/activity/queries";
import { requireUser } from "@/lib/auth/session";
import { getUnits } from "@/lib/units/queries";
import { addDays } from "@/lib/nutrition";
import { getUserToday } from "@/lib/time/server";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage() {
  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
      <Link href="/activity/import" className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-muted/50">
        <HeartPulse className="size-5 shrink-0 text-rose-500" aria-hidden />
        <span className="flex-1">
          <span className="block font-medium">Import from Apple Health</span>
          <span className="text-sm text-muted-foreground">Workouts, active energy and weigh-ins. Read on your device.</span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ActivityContent />
      </Suspense>
    </div>
  );
}

async function ActivityContent() {
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const [rows, weightKg, sync, units] = await Promise.all([
    getRecentActivities(supabase, addDays(today, -30)),
    getLatestWeightKg(supabase),
    getHealthSyncStatus(supabase, today),
    getUnits(supabase, userId),
  ]);
  const imported = rows.filter((r) => r.source !== "manual").map((r) => ({ date: r.performed_on, type: r.type }));

  return (
    <>
      <HealthSyncCard status={sync} />
      <section className="rounded-xl border bg-card p-4">
        <h2 className="mb-4 text-lg font-semibold">Add activity</h2>
        <AddActivityForm today={today} weightKg={weightKg} imported={imported} unit={units.weight} />
      </section>
      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Last 30 days</h2>
        <ActivityList rows={rows} />
      </section>
    </>
  );
}
