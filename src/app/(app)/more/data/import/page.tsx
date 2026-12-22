import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getUserTimeZone } from "@/lib/time/server";
import { getUnits } from "@/lib/units/queries";
import { summariseImportBatches } from "@/lib/workouts/csvImport";
import type { LibraryExercise } from "@/lib/workouts/csvImportMatch";
import { asTrackingType } from "@/lib/workouts/tracking";
import { pageGrid } from "../../styles";
import { EarlierImports } from "./EarlierImports";
import { ImportFlow } from "./ImportFlow";

/** Every imported workout's batch and dates, paged (Supabase returns at most 1,000 rows a request). */
async function importedWorkouts(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], userId: string) {
  const PAGE = 1000;
  const rows: { import_batch: string | null; performed_on: string; created_at: string }[] = [];
  for (let page = 0; page < 50; page++) {
    const { data, error } = await supabase
      .from("workout_logs")
      .select("import_batch, performed_on, created_at")
      .eq("user_id", userId)
      .not("import_batch", "is", null)
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error || !data) break;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

export const metadata: Metadata = { title: "Import workouts" };

export default function ImportPage() {
  return (
    <div className={pageGrid}>
      <PageHeader
        title="Import workouts"
        description="Bring your history over from another workout app's CSV export."
        back={{ href: "/more/data", label: "Your data" }}
      />
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <ImportContent />
      </Suspense>
    </div>
  );
}

async function ImportContent() {
  const { supabase, userId } = await requireUser();
  const [units, timeZone, exercisesRes, imported] = await Promise.all([
    getUnits(supabase, userId),
    getUserTimeZone(),
    supabase.from("exercises").select("slug, name, tracking_type, user_id").is("archived_at", null).order("name").limit(1000),
    importedWorkouts(supabase, userId),
  ]);
  const toLibrary = (e: { slug: string; name: string; tracking_type: string }): LibraryExercise => ({ slug: e.slug, name: e.name, trackingType: asTrackingType(e.tracking_type) });
  const rows = exercisesRes.data ?? [];
  return (
    <>
      <ImportFlow
        library={rows.filter((e) => !e.user_id).map(toLibrary)}
        custom={rows.filter((e) => e.user_id === userId).map(toLibrary)}
        units={units}
        timeZone={timeZone ?? null}
      />
      <EarlierImports batches={summariseImportBatches(imported)} />
    </>
  );
}
