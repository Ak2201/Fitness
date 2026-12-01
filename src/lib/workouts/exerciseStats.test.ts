import { describe, expect, it } from "vitest";
import { CHART_METRICS, exercisePoints } from "./exerciseStats";
import { TRACKING_TYPES } from "./tracking";

const s = (date: string, sets: [number, number][]) => ({ date, isDeload: false, sets: sets.map(([weightKg, reps]) => ({ weightKg, reps, rpe: null, targetReps: null })) });
const timed = (date: string, sets: { d?: number; m?: number; w?: number }[]) => ({
  date,
  isDeload: false,
  sets: sets.map((x) => ({ weightKg: x.w ?? 0, reps: 0, rpe: null, targetReps: null, durationSeconds: x.d ?? null, distanceM: x.m ?? null })),
});

describe("exercisePoints", () => {
  it("one point per session, oldest first, with best e1RM, heaviest, volume and best set", () => {
    const pts = exercisePoints([s("2026-12-03", [[82.5, 6], [80, 8]]), s("2026-11-30", [[80, 8], [80, 7]])]);
    expect(pts.map((p) => p.date)).toEqual(["2026-11-30", "2026-12-03"]);
    expect(pts[1].values).toMatchObject({ e1rm: 101.3, heaviestKg: 82.5, volumeKg: 1135 });
    expect(pts[1].best).toEqual({ weightKg: 80, reps: 8, durationSeconds: null, distanceM: null });
  });

  it("bodyweight/high-rep sessions have no e1RM", () => {
    expect(exercisePoints([s("2026-12-01", [[0, 20]])])[0].values).toMatchObject({ e1rm: null, heaviestKg: 0, volumeKg: 0 });
  });

  it("reps only: most and total reps", () => {
    expect(exercisePoints([s("2026-12-01", [[0, 20], [0, 15]])], "bodyweight_reps")[0].values).toMatchObject({ mostReps: 20, totalReps: 35, e1rm: null, volumeKg: 0 });
  });

  it("assisted: least assistance; best set is the least help", () => {
    const [p] = exercisePoints([s("2026-12-01", [[30, 8], [20, 6]])], "assisted_bodyweight");
    expect(p.values.leastAssistKg).toBe(20);
    expect(p.best?.weightKg).toBe(20);
  });

  it("timed holds: longest and total time", () => {
    expect(exercisePoints([timed("2026-12-01", [{ d: 45 }, { d: 60 }])], "duration")[0].values).toMatchObject({ longestSeconds: 60, totalSeconds: 105 });
  });

  it("runs: distance, time and pace", () => {
    const [p] = exercisePoints([timed("2026-12-01", [{ m: 5000, d: 1500 }])], "distance_duration");
    expect(p.values).toMatchObject({ distanceM: 5000, totalSeconds: 1500, paceSecPerKm: 300 });
    expect(p.best).toMatchObject({ distanceM: 5000, durationSeconds: 1500 });
  });

  it("every tracking type has charts", () => {
    for (const t of TRACKING_TYPES) expect(CHART_METRICS[t].length).toBeGreaterThan(0);
  });
});
