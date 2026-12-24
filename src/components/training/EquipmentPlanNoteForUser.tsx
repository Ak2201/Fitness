import { requireUser } from "@/lib/auth/session";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { EquipmentPlanNote } from "./EquipmentPlanNote";

/** EquipmentPlanNote with the signed-in user's saved equipment (Phase 19). Server component. */
export async function EquipmentPlanNoteForUser({ slugs }: { slugs: readonly string[] }) {
  const { supabase, userId } = await requireUser();
  const settings = await getWorkoutSettings(supabase, userId);
  return <EquipmentPlanNote slugs={slugs} items={settings.equipment.items} />;
}
