import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  Bell,
  Bot,
  Database,
  CalendarDays,
  Palette,
  ChevronRight,
  ClipboardList,
  HeartPulse,
  RefreshCw,
  Ruler,
  User,
  Watch,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan } from "@/lib/plans/queries";
import { LogoutButton } from "@/components/pwa/LogoutButton";

export const metadata: Metadata = { title: "More" };

export default function MorePage() {
  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">More</h1>
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <MoreContent />
      </Suspense>
    </div>
  );
}

async function MoreContent() {
  const { supabase, userId, email } = await requireUser();
  const plan = await getLatestPlan(supabase, userId);

  return (
    <div className="grid gap-5">
      {email && <p className="-mt-4 text-sm text-muted-foreground">{email}</p>}

      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {plan && <Row href={`/plan/${plan.id}`} icon={ClipboardList} label="My plan" detail={`v${plan.version}`} />}
        {plan && <Row href="/more/schedule" icon={CalendarDays} label="Training days" />}
        <Row href="/more/units" icon={Ruler} label="Units" />
        <Row href="/more/appearance" icon={Palette} label="Appearance" />
        <Row href="/more/reminders" icon={Bell} label="Reminders" />
        <Row href="/more/shortcuts" icon={Zap} label="iPhone Shortcuts" />
        <Row href="/more/watch" icon={Watch} label="Apple Watch" />
        <Row href="/more/data" icon={Database} label="Your data" />
        <Row href="/onboarding" icon={RefreshCw} label={plan ? "Update my plan" : "Set up my plan"} />
        <Row href="/activity" icon={HeartPulse} label="Activity & Apple Health" />
        <Row href="/coach" icon={Bot} label="Coach" />
        <Row href="/more/profile" icon={User} label="Profile" />
      </ul>

      <LogoutButton />
    </div>
  );
}

function Row({
  href,
  icon: Icon,
  label,
  detail,
  phase,
}: {
  href?: string;
  icon: LucideIcon;
  label: string;
  detail?: string;
  phase?: number;
}) {
  const content = (
    <>
      <Icon className="size-5 text-muted-foreground" aria-hidden />
      <span className="flex-1 font-medium">{label}</span>
      {detail && <span className="text-muted-foreground">{detail}</span>}
      {phase ? <Badge variant="secondary">Phase {phase}</Badge> : <ChevronRight className="size-4 text-muted-foreground" aria-hidden />}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="flex items-center gap-3 px-4 py-3.5 text-sm transition-colors hover:bg-muted/50">
          {content}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3.5 text-sm opacity-70">{content}</div>
      )}
    </li>
  );
}
