import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { toTimeInput } from "@/lib/reminders/vapid";
import { pageGrid } from "../styles";
import { RemindersForm } from "./RemindersForm";

export const metadata: Metadata = { title: "Reminders" };

export default function RemindersPage() {
  return (
    <div className={pageGrid}>
      <PageHeader
        title="Reminders"
        description="A nudge to log meals, weigh in, or train. Skipped automatically when you've already done it that day."
        back={{ href: "/more", label: "More" }}
      />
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
