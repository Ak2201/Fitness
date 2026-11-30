import { estimateSessionMinutes } from "./sessionSize";

export function formatRest(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}:${String(s).padStart(2, "0")}` : `${m} min`;
}

export function sessionMinutes(exercises: readonly { sets: number; rest_seconds: number }[]): number {
  return estimateSessionMinutes(exercises.map((e) => ({ sets: e.sets, restSeconds: e.rest_seconds })));
}
