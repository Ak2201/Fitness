import { describe, expect, it } from "vitest";
import { exercisePoints } from "./exerciseStats";

const s = (date: string, sets: [number, number][]) => ({ date, isDeload: false, sets: sets.map(([weightKg, reps]) => ({ weightKg, reps, rpe: null, targetReps: null })) });

describe("exercisePoints", () => {
  it("one point per session, oldest first, with best e1RM, heaviest, volume and best set", () => {
    const pts = exercisePoints([s("2026-12-03", [[82.5, 6], [80, 8]]), s("2026-11-30", [[80, 8], [80, 7]])]);
    expect(pts.map((p) => p.date)).toEqual(["2026-11-30", "2026-12-03"]);
    expect(pts[1]).toEqual({ date: "2026-12-03", e1rm: 101.3, heaviestKg: 82.5, volumeKg: 1135, bestSet: "80 × 8" });
  });
  it("bodyweight/high-rep sessions have no e1RM", () => {
    expect(exercisePoints([s("2026-12-01", [[0, 20]])])[0]).toMatchObject({ e1rm: null, heaviestKg: 0, volumeKg: 0 });
  });
});
