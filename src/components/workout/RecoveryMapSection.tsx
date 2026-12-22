import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { muscleRecovery } from "@/lib/workouts/recovery";
import { getRecoverySets } from "@/lib/workouts/recoveryQueries";
import { RecoveryMap } from "./RecoveryMap";

/** The recovery map with its own loading placeholder, so it never holds up the rest of the Workout tab. */
export function RecoveryMapSection() {
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full rounded-2xl" aria-label="Loading muscle recovery" />}>
      <RecoveryMapLoader />
    </Suspense>
  );
}

async function RecoveryMapLoader() {
  const { supabase } = await requireUser();
  const now = new Date();
  const sets = await getRecoverySets(supabase, now);
  return <RecoveryMap result={muscleRecovery(sets, now)} />;
}
