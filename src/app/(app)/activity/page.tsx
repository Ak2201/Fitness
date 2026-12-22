import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, HeartPulse } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Card, CardContent } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { ListGroup } from "@/components/ui/list";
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Activity" />
      <ListGroup>
        {/* Own row instead of ListRow: the second line says where the file is read, so it wraps rather than truncating. */}
        <li>
          <Link
            href="/activity/import"
            className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] active:bg-surface-3"
          >
            <IconTile>
              <HeartPulse />
            </IconTile>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] leading-5 font-medium">Import from Apple Health</span>
              <span className="block text-[13px] leading-[18px] text-muted-foreground">Workouts, active energy and weigh-ins. Read on your device.</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
          </Link>
        </li>
      </ListGroup>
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
      <section className="grid gap-3">
        <SectionHeader title="Add activity" />
        <Card>
          <CardContent>
            <AddActivityForm today={today} weightKg={weightKg} imported={imported} unit={units.weight} />
          </CardContent>
        </Card>
      </section>
      <section className="grid gap-3">
        <SectionHeader title="Last 30 days" />
        <ActivityList rows={rows} />
      </section>
    </>
  );
}
