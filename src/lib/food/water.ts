/** Water: one glass is 250 ml. Totals are worked out from the day's logged amounts. */
export const GLASS_ML = 250;
export const DEFAULT_WATER_GOAL_ML = 2500;
export const WATER_GOAL_CHOICES = [1500, 2000, 2500, 3000, 3500, 4000] as const;

export interface WaterDay {
  ml: number;
  goalMl: number;
  /** Full glasses drunk (rounded down) and glasses in the goal (rounded up). */
  glasses: number;
  goalGlasses: number;
  /** 0–1, capped. */
  progress: number;
}

export function waterDay(amounts: readonly number[], goalMl: number): WaterDay {
  const ml = amounts.reduce((t, a) => t + Math.max(0, a), 0);
  const goal = Math.max(GLASS_ML, goalMl);
  return {
    ml,
    goalMl: goal,
    glasses: Math.floor(ml / GLASS_ML),
    goalGlasses: Math.ceil(goal / GLASS_ML),
    progress: Math.min(1, ml / goal),
  };
}

/** "1.25 L" / "750 ml". */
export function formatWater(ml: number): string {
  return ml >= 1000 ? `${String(Math.round(ml / 10) / 100)} L` : `${ml} ml`;
}
