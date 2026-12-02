import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { WatchPairing } from "./WatchPairing";
import { WatchShortcuts } from "./WatchShortcuts";

export const metadata: Metadata = { title: "Apple Watch" };

export default function WatchPage() {
  return (
    <div className="grid gap-5">
      <Link href="/more" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> More
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Apple Watch</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Log your gym sessions from your wrist. Quickest: the Watch Shortcuts below (nothing to install). Or install the full FitPlan
          watch app and pair it. Everything shows up here straight away.
        </p>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <WatchContent />
      </Suspense>
    </div>
  );
}

async function WatchContent() {
  const { supabase, email } = await requireUser();
  const { data: devices } = await supabase
    .from("watch_devices")
    .select("id, name, created_at, paired_at, last_seen_at, kind")
    .order("created_at", { ascending: false });
  return (
    <>
      <WatchShortcuts email={email} />
      <WatchPairing email={email} devices={devices ?? []} />
    </>
  );
}
