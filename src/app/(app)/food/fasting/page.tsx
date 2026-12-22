import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { FastingTimer } from "@/components/fasting/FastingTimer";
import { requireUser } from "@/lib/auth/session";
import { fastingStreak, summarizeFasts } from "@/lib/fasting/fasting";
import { getRecentFasts } from "@/lib/fasting/queries";
import { ageFromDob } from "@/lib/nutrition/bmr";
import { getUserTimeZone, getUserToday } from "@/lib/time/server";

export const metadata: Metadata = { title: "Fasting" };

/** Fasts read for the streak and totals; the history list shows the newest 30 of them. */
const READ_FASTS = 120;
const HISTORY_SHOWN = 30;

export default function FastingPage() {
  return (
    <div className="grid gap-5">
      <Link href="/food" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Food
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Fasting</h1>
      <Suspense fallback={<PageSkeleton hero cards={2} />}>
        <Fasting />
      </Suspense>
    </div>
  );
}

async function Fasting() {
  const { supabase, userId } = await requireUser();
  const [fasts, profile, today, timeZone] = await Promise.all([
    getRecentFasts(supabase, READ_FASTS),
    supabase.from("profiles").select("date_of_birth").eq("id", userId).maybeSingle(),
    getUserToday(),
    getUserTimeZone(),
  ]);

  const dob = profile.data?.date_of_birth ?? null;
  let ageYears: number | null = null;
  if (dob) {
    try {
      ageYears = ageFromDob(dob, today);
    } catch {
      ageYears = null;
    }
  }
  const running = fasts.find((f) => f.endedAt === null) ?? null;
  const finished = fasts.filter((f) => f.endedAt !== null);
  const { completed, longestMs } = summarizeFasts(finished);

  return (
    <FastingTimer
      running={running}
      history={finished.slice(0, HISTORY_SHOWN)}
      streak={fastingStreak(finished, timeZone, today)}
      summary={{ completed, longestMs }}
      ageYears={ageYears}
    />
  );
}
