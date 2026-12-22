import { describe, expect, it } from "vitest";
import {
  FULL_LOAD_SETS,
  formatHoursAgo,
  HALF_LIFE_HOURS,
  RECOVERY_WINDOW_HOURS,
  muscleRecovery,
  recoveryStatus,
  type RecoveryMuscle,
  type RecoverySet,
} from "./recovery";

const NOW = "2026-12-20T12:00:00.000Z";
const hoursAgo = (h: number) => new Date(Date.parse(NOW) - h * 3_600_000).toISOString();

function set(partial: Partial<RecoverySet> = {}): RecoverySet {
  return {
    performedAt: hoursAgo(0),
    setType: "normal",
    primaryMuscle: "chest",
    secondaryMuscles: [],
    trackingType: "weight_reps",
    reps: 8,
    durationSeconds: null,
    distanceM: null,
    ...partial,
  };
}
const many = (n: number, partial: Partial<RecoverySet> = {}) => Array.from({ length: n }, () => set(partial));
const of = (muscles: RecoveryMuscle[], m: string) => {
  const found = muscles.find((x) => x.muscle === m);
  if (!found) throw new Error(`missing ${m}`);
  return found;
};

describe("recoveryStatus", () => {
  it("uses the documented thresholds", () => {
    expect(recoveryStatus(100)).toBe("fresh");
    expect(recoveryStatus(90)).toBe("fresh");
    expect(recoveryStatus(89)).toBe("recovering");
    expect(recoveryStatus(50)).toBe("recovering");
    expect(recoveryStatus(49)).toBe("worked");
    expect(recoveryStatus(0)).toBe("worked");
  });
});

describe("muscleRecovery", () => {
  it("with no sets every muscle is fresh, never trained, and ready", () => {
    const r = muscleRecovery([], NOW);
    expect(r.hasData).toBe(false);
    expect(r.muscles.every((m) => m.status === "fresh" && m.percentRecovered === 100 && m.hoursSince === null)).toBe(true);
    expect(r.muscles.some((m) => (m.muscle as string) === "cardio")).toBe(false);
    expect(r.ready).toHaveLength(r.muscles.length);
  });

  it("a hard chest session just now leaves chest worked at 0%", () => {
    const r = muscleRecovery(many(FULL_LOAD_SETS), NOW);
    expect(r.hasData).toBe(true);
    const chest = of(r.muscles, "chest");
    expect(chest).toMatchObject({ status: "worked", percentRecovered: 0, hoursSince: 0 });
    expect(r.ready).not.toContain("chest");
    expect(r.ready).toContain("back");
  });

  it("ignores warm-ups and sets that were never done", () => {
    const r = muscleRecovery([...many(10, { setType: "warmup" }), ...many(10, { reps: 0 })], NOW);
    expect(r.hasData).toBe(false);
    expect(of(r.muscles, "chest")).toMatchObject({ status: "fresh", percentRecovered: 100, hoursSince: null });
  });

  it("ignores cardio and duration-only exercises for load", () => {
    const r = muscleRecovery(
      [
        ...many(10, { primaryMuscle: "cardio", trackingType: "distance_duration", reps: null, durationSeconds: 1200, distanceM: 3000 }),
        ...many(10, { primaryMuscle: "abs", trackingType: "duration", reps: null, durationSeconds: 60 }),
      ],
      NOW,
    );
    expect(r.hasData).toBe(false);
    expect(of(r.muscles, "abs").percentRecovered).toBe(100);
  });

  it("counts a secondary muscle as half a set", () => {
    // 4 sets: primary load 4 (50% of a full load), secondary load 2 (25%).
    const r = muscleRecovery(many(4, { primaryMuscle: "chest", secondaryMuscles: ["triceps", "cardio"] }), NOW);
    expect(of(r.muscles, "chest").percentRecovered).toBe(100 - Math.round((4 / FULL_LOAD_SETS) * 100));
    expect(of(r.muscles, "triceps").percentRecovered).toBe(100 - Math.round((2 / FULL_LOAD_SETS) * 100));
    expect(of(r.muscles, "triceps").hoursSince).toBe(0);
  });

  it("does not count a muscle twice when it is listed as both primary and secondary", () => {
    const r = muscleRecovery(many(4, { primaryMuscle: "chest", secondaryMuscles: ["chest"] }), NOW);
    expect(of(r.muscles, "chest").percentRecovered).toBe(50);
  });

  it("fatigue halves every half-life: 36 h for a large muscle, 24 h for a small one", () => {
    expect(HALF_LIFE_HOURS.chest).toBe(36);
    expect(HALF_LIFE_HOURS.biceps).toBe(24);
    const chest = of(muscleRecovery(many(FULL_LOAD_SETS, { performedAt: hoursAgo(36) }), NOW).muscles, "chest");
    expect(chest).toMatchObject({ percentRecovered: 50, status: "recovering", hoursSince: 36 });
    const biceps = of(muscleRecovery(many(FULL_LOAD_SETS, { primaryMuscle: "biceps", performedAt: hoursAgo(24) }), NOW).muscles, "biceps");
    expect(biceps).toMatchObject({ percentRecovered: 50, status: "recovering" });
    const later = of(muscleRecovery(many(FULL_LOAD_SETS, { performedAt: hoursAgo(72) }), NOW).muscles, "chest");
    expect(later.percentRecovered).toBe(75);
    const rested = of(muscleRecovery(many(FULL_LOAD_SETS, { performedAt: hoursAgo(130) }), NOW).muscles, "chest");
    expect(rested.status).toBe("fresh");
  });

  it("adds up fatigue from several sessions", () => {
    const r = muscleRecovery([...many(4, { performedAt: hoursAgo(36) }), ...many(4, { performedAt: hoursAgo(0) })], NOW);
    // 4 × 0.5 + 4 = 6 of 8 → 25% recovered.
    expect(of(r.muscles, "chest")).toMatchObject({ percentRecovered: 25, status: "worked", hoursSince: 0 });
  });

  it("leaves out sets older than the window and treats future times as now", () => {
    const old = muscleRecovery(many(10, { performedAt: hoursAgo(RECOVERY_WINDOW_HOURS + 1) }), NOW);
    expect(old.hasData).toBe(false);
    const future = muscleRecovery(many(FULL_LOAD_SETS, { performedAt: hoursAgo(-2) }), NOW);
    expect(of(future.muscles, "chest")).toMatchObject({ percentRecovered: 0, hoursSince: 0 });
  });

  it("works for custom exercises from their primary muscle", () => {
    const r = muscleRecovery(many(FULL_LOAD_SETS, { primaryMuscle: "glutes", secondaryMuscles: [] }), NOW);
    expect(of(r.muscles, "glutes").status).toBe("worked");
  });

  it("is deterministic and sorts ready muscles: most recovered first, then never trained, then body order", () => {
    const sets = [...many(1, { primaryMuscle: "quads", performedAt: hoursAgo(100) }), ...many(FULL_LOAD_SETS, { primaryMuscle: "back" })];
    const a = muscleRecovery(sets, NOW);
    const b = muscleRecovery([...sets].reverse(), NOW);
    expect(a).toEqual(b);
    expect(a.ready).not.toContain("back");
    // Never-trained muscles (100%) come before quads (trained 100 h ago, slightly under 100%).
    expect(a.ready.indexOf("chest")).toBeLessThan(a.ready.indexOf("quads"));
    expect(a.ready[0]).toBe("chest");
  });
});

describe("formatHoursAgo", () => {
  it("reads naturally", () => {
    expect(formatHoursAgo(null)).toBe("not in the last 7 days");
    expect(formatHoursAgo(0)).toBe("just now");
    expect(formatHoursAgo(5)).toBe("5 h ago");
    expect(formatHoursAgo(50)).toBe("2 days ago");
  });
});
