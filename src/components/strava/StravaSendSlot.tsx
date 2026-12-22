import "server-only";
import { requireUser } from "@/lib/auth/session";
import { getStravaStatus } from "@/lib/strava/service.server";
import { SendToStrava } from "./SendToStrava";

/** The Strava block on a finished workout's summary: nothing unless Strava is set up and this user connected it. */
export async function StravaSendSlot({ workoutId, activityId, justFinished }: { workoutId: string; activityId: number | null; justFinished: boolean }) {
  const { supabase, userId } = await requireUser();
  const { connection } = await getStravaStatus(supabase, userId);
  if (!connection) return null;
  return <SendToStrava workoutId={workoutId} activityId={activityId} canUpload={connection.canUpload} autoUploading={justFinished && connection.autoUpload && connection.canUpload} />;
}
