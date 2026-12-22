import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Bell, Bot, Database, CalendarDays, Dumbbell, Link2, Palette, ChevronRight, ClipboardList, HeartPulse, RefreshCw, Ruler, User, Watch, Zap } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ListGroup, ListRow } from "@/components/ui/list";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan } from "@/lib/plans/queries";
import { stravaConfig } from "@/lib/strava/config";
import { LogoutButton } from "@/components/pwa/LogoutButton";
import { pageGrid } from "./styles";

export const metadata: Metadata = { title: "More" };

export default function MorePage() {
  return (
    <div className={pageGrid}>
      <PageHeader title="More" />
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <MoreContent />
      </Suspense>
    </div>
  );
}

async function MoreContent() {
  const { supabase, userId, email } = await requireUser();
  const plan = await getLatestPlan(supabase, userId);

  return (
    <div className={pageGrid}>
      {/* Account: one tall row. ListRow's icon tile is square and 36 px, so the avatar row is written by hand. */}
      <ListGroup>
        <li>
          <Link
            href="/more/profile"
            className="flex min-h-18 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] active:bg-surface-3"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-lg font-semibold text-brand-text uppercase" aria-hidden>
              {email ? email.charAt(0) : <User className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] leading-5 font-medium">Profile</span>
              {email && <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">{email}</span>}
            </span>
            <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
          </Link>
        </li>
      </ListGroup>

      <ListGroup label="Plan">
        <ListRow href="/coach" icon={<Bot />} iconTone="brand" title="Coach" />
        {plan && <ListRow href={`/plan/${plan.id}`} icon={<ClipboardList />} title="My plan" value={`v${plan.version}`} />}
        {plan && <ListRow href="/more/schedule" icon={<CalendarDays />} title="Training days" />}
        <ListRow href="/onboarding" icon={<RefreshCw />} title={plan ? "Update my plan" : "Set up my plan"} />
      </ListGroup>

      <ListGroup label="Health & devices">
        <ListRow href="/activity" icon={<HeartPulse />} title="Activity & Apple Health" />
        <ListRow href="/more/watch" icon={<Watch />} title="Apple Watch" />
        <ListRow href="/more/shortcuts" icon={<Zap />} title="iPhone Shortcuts" />
        {stravaConfig() && <ListRow href="/more/connections" icon={<Link2 />} title="Connections" />}
        <ListRow href="/more/reminders" icon={<Bell />} title="Reminders" />
      </ListGroup>

      <ListGroup label="Preferences">
        <ListRow href="/more/units" icon={<Ruler />} title="Units" />
        <ListRow href="/more/workout-settings" icon={<Dumbbell />} title="Workout settings" />
        <ListRow href="/more/appearance" icon={<Palette />} title="Appearance" />
      </ListGroup>

      <ListGroup label="Data">
        <ListRow href="/more/data" icon={<Database />} title="Your data" />
      </ListGroup>

      <LogoutButton />
    </div>
  );
}
