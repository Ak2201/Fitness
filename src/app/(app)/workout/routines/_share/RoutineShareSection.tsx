import { SectionHeader } from "@/components/layout/SectionHeader";
import { requireUser } from "@/lib/auth/session";
import { ShareLinkControls } from "./ShareLinkControls";

/** The "Share" section of a routine's page: whether a link exists (RLS: only the owner's own shares). */
export async function RoutineShareSection({ routineId }: { routineId: string }) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("routine_shares").select("id").eq("routine_id", routineId).limit(1);
  return (
    <section className="grid gap-3" aria-labelledby="routine-share-heading">
      <SectionHeader id="routine-share-heading" title="Share" />
      <ShareLinkControls routineId={routineId} initiallyShared={(data?.length ?? 0) > 0} />
    </section>
  );
}
