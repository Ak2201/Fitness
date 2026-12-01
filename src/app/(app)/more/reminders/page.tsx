import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { toTimeInput } from "@/lib/reminders/vapid";
import { RemindersForm } from "./RemindersForm";

export const metadata: Metadata = { title: "Reminders" };

export default function RemindersPage() {
  return (
    <div className="grid gap-5">
      <Link href="/more" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> More
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reminders</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A nudge to log meals, weigh in, or train. Skipped automatically when you&apos;ve already done it that day.
        </p>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <RemindersContent />
      </Suspense>
    </div>
  );
}

async function RemindersContent() {
  const { supabase } = await requireUser();
  const [{ data: settings }, { count }] = await Promise.all([
    supabase.from("reminder_settings").select("*").maybeSingle(),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }),
  ]);
  return (
    <RemindersForm
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null}
      phones={count ?? 0}
      initial={{
        breakfast: toTimeInput(settings?.breakfast_at),
        lunch: toTimeInput(settings?.lunch_at),
        dinner: toTimeInput(settings?.dinner_at),
        weighIn: toTimeInput(settings?.weigh_in_at),
        gym: toTimeInput(settings?.gym_at),
      }}
    />
  );
}
