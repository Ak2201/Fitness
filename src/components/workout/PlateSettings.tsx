"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { WeightUnit } from "@/lib/units";
import { PLATE_SETS } from "@/lib/workouts/plates";
import type { WarmupStep } from "@/lib/workouts/warmup";

/** The user's plates and bars per unit and warm-up steps (More → Workout settings), for the plate calculator and warm-up preview. */
export interface PlateKit {
  plates: Record<WeightUnit, readonly number[]>;
  bars: Record<WeightUnit, readonly number[]>;
  warmupSteps?: readonly WarmupStep[];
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

/**
 * Options for warmupSets() in the browser preview, matching what addWarmupSets works out on the server. Without a
 * provider everything is undefined, so warmupSets falls back to its defaults (the same as the server's defaults).
 */
export function useWarmupOptions(unit: WeightUnit): { steps?: readonly WarmupStep[]; plates?: readonly number[]; bars?: readonly number[] } {
  const kit = useContext(PlateKitContext);
  if (!kit) return {};
  return { steps: kit.warmupSteps?.length ? kit.warmupSteps : undefined, plates: kit.plates[unit], bars: kit.bars[unit] };
}
