import type { Metadata } from "next";
import { Suspense } from "react";
import { Link2Off } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status";
import { requireUser } from "@/lib/auth/session";
import { getStravaStatus } from "@/lib/strava/service.server";
import { pageGrid } from "../styles";
import { StravaConnection } from "./StravaConnection";

export const metadata: Metadata = { title: "Connections" };

/** Outcome flags from /api/strava/callback (?strava=…). */
const OUTCOMES: Record<string, { tone: "success" | "error" | "warning" | "info"; text: string }> = {
  connected: { tone: "success", text: "Strava is connected." },
  denied: { tone: "info", text: "Strava wasn't connected: access was not allowed." },
  scope: { tone: "warning", text: "Strava wasn't connected: permission to add activities was not given. Connect again and allow uploads." },
  expired: { tone: "error", text: "That connection attempt expired or didn't match. Please try again." },
  error: { tone: "error", text: "Couldn't connect to Strava. Please try again." },
  off: { tone: "info", text: "Strava isn't set up on this server yet." },
};

export default function ConnectionsPage({ searchParams }: PageProps<"/more/connections">) {
  return (
    <div className={pageGrid}>
      <PageHeader title="Connections" description="Other services FitPlan can send your workouts to." back={{ href: "/more", label: "More" }} />
      <Suspense fallback={<PageSkeleton hero={false} cards={1} />}>
        <ConnectionsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ConnectionsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, { supabase, userId }] = await Promise.all([searchParams, requireUser()]);
  const status = await getStravaStatus(supabase, userId);
  // "off" repeats the empty state below, so it only shows while Strava is set up (e.g. it was switched off and on again).
  const flag = typeof sp.strava === "string" && Object.hasOwn(OUTCOMES, sp.strava) && !(sp.strava === "off" && !status.enabled) ? OUTCOMES[sp.strava] : undefined;

  return (
    <div className={pageGrid}>
      {flag && (
        <StatusMessage tone={flag.tone} role={flag.tone === "error" ? "alert" : "status"}>
          {flag.text}
        </StatusMessage>
      )}
      {status.enabled ? (
        <StravaConnection connection={status.connection} />
      ) : (
        <EmptyState icon={Link2Off}>Strava isn&apos;t set up on this server yet. Once it is, you can connect it here.</EmptyState>
      )}
    </div>
  );
}
