import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { pageGrid } from "../styles";
import { WatchPairing } from "./WatchPairing";
import { WatchShortcuts } from "./WatchShortcuts";

export const metadata: Metadata = { title: "Apple Watch" };

export default function WatchPage() {
  return (
    <div className={pageGrid}>
      <PageHeader
        title="Apple Watch"
        description="Log your gym sessions from your wrist. Quickest: the Watch Shortcuts below (nothing to install). Or install the full FitPlan watch app and pair it. Everything shows up here straight away."
        back={{ href: "/more", label: "More" }}
      />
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
