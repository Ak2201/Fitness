import "server-only";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth/session";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";
import { PlateSettingsProvider } from "./PlateSettings";
import { KeypadProvider } from "./keypad/Keypad";

/** Server wrapper: reads the signed-in user's plates and bars and gives them (and the warm-up steps) to the plate calculator and warm-up preview below it, and mounts the app keypad if chosen. */
export async function UserPlateSettings({ children }: { children: ReactNode }) {
  const { supabase, userId } = await requireUser();
  const { plates, bars, warmupSteps, keypad } = await getWorkoutSettings(supabase, userId);
  return (
    <PlateSettingsProvider kit={{ plates, bars, warmupSteps }}>
      {/* Phase 16: the app's own number keypad in the set logger when chosen in Workout settings. */}
      <KeypadProvider enabled={keypad === "app"}>{children}</KeypadProvider>
    </PlateSettingsProvider>
  );
}
