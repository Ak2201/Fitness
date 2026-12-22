import "server-only";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth/session";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { PlateSettingsProvider } from "./PlateSettings";

/** Server wrapper: reads the signed-in user's plates and bars and gives them to the plate calculator below it. */
export async function UserPlateSettings({ children }: { children: ReactNode }) {
  const { supabase, userId } = await requireUser();
  const { plates, bars } = await getWorkoutSettings(supabase, userId);
  return <PlateSettingsProvider kit={{ plates, bars }}>{children}</PlateSettingsProvider>;
}
