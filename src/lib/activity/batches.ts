import type { ImportSummary } from "./aggregate";

/** Splits an import into server-sized batches (each list ≤ size per batch). */
export function toBatches(s: ImportSummary, size = 500) {
  const n = Math.max(Math.ceil(s.dailyEnergy.length / size), Math.ceil(s.workouts.length / size), Math.ceil(s.weighIns.length / size));
  return Array.from({ length: n }, (_, i) => ({
    dailyEnergy: s.dailyEnergy.slice(i * size, (i + 1) * size),
    workouts: s.workouts.slice(i * size, (i + 1) * size),
    weighIns: s.weighIns.slice(i * size, (i + 1) * size),
  }));
}
