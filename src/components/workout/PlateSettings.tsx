"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { WeightUnit } from "@/lib/units";
import { PLATE_SETS } from "@/lib/workouts/plates";

/** The user's plates and bars per unit (More → Workout settings), for the plate calculator. */
export interface PlateKit {
  plates: Record<WeightUnit, readonly number[]>;
  bars: Record<WeightUnit, readonly number[]>;
}

const PlateKitContext = createContext<PlateKit | null>(null);

export function PlateSettingsProvider({ kit, children }: { kit: PlateKit; children: ReactNode }) {
  return <PlateKitContext.Provider value={kit}>{children}</PlateKitContext.Provider>;
}

/** Plates and bars for one unit: the user's own when a provider is mounted, else the standard set. */
export function usePlateKit(unit: WeightUnit): { plates: readonly number[]; bars: readonly number[] } {
  const kit = useContext(PlateKitContext);
  const plates = kit?.plates[unit];
  const bars = kit?.bars[unit];
  return {
    plates: plates?.length ? plates : PLATE_SETS[unit].plates,
    bars: bars?.length ? bars : PLATE_SETS[unit].bars,
  };
}
