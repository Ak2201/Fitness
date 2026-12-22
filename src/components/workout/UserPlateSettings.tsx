import "server-only";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth/session";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { PlateSettingsProvider } from "./PlateSettings";

/** Server wrapper: reads the signed-in user's plates and bars and gives them (and the warm-up steps) to the plate calculator and warm-up preview below it. */
export async function UserPlateSettings({ children }: { children: ReactNode }) {
  const { supabase, userId } = await requireUser();
  const { plates, bars, warmupSteps } = await getWorkoutSettings(supabase, userId);
  return <PlateSettingsProvider kit={{ plates, bars, warmupSteps }}>{children}</PlateSettingsProvider>;
}
