import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Bot, CalendarDays, ChevronRight, ClipboardList, HeartPulse, LogOut, RefreshCw, User, type LucideIcon } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { getLatestPlan } from "@/lib/plans/queries";
import { logOut } from "../../(auth)/actions";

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
        <Row href="/onboarding" icon={RefreshCw} label={plan ? "Update my plan" : "Set up my plan"} />
        <Row href="/activity" icon={HeartPulse} label="Activity & Apple Health" />
        <Row href="/coach" icon={Bot} label="Coach" />
        <Row icon={User} label="Profile" phase={4} />
      </ul>

      <form action={logOut}>
        <button
          type="submit"
          className="flex w-full items-center gap-3 rounded-xl border bg-card px-4 py-3.5 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/5"
        >
          <LogOut className="size-5" aria-hidden /> Log out
        </button>
      </form>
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
