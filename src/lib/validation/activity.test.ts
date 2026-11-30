import { describe, expect, it } from "vitest";
import { makeActivitySchema, makeImportBatchSchema, MAX_BATCH } from "./activity";

const TODAY = "2026-12-01";
const activity = makeActivitySchema(TODAY);
const batch = makeImportBatchSchema(TODAY);

describe("activity schema", () => {
  const ok = { date: TODAY, type: "badminton", intensity: "moderate", durationMin: 60, caloriesOverride: null };
  it("accepts estimate or override", () => {
    expect(activity.safeParse(ok).success).toBe(true);
    expect(activity.safeParse({ ...ok, caloriesOverride: 455 }).success).toBe(true);
  });
  it.each([
    [{ type: "quidditch" }],
    [{ intensity: "extreme" }],
    [{ durationMin: 0 }],
    [{ durationMin: 1500 }],
    [{ caloriesOverride: 9000 }],
    [{ date: "2026-12-05" }],
    [{ date: "2024-11-01" }],
  ])("rejects %o", (patch) => expect(activity.safeParse({ ...ok, ...patch }).success).toBe(false));
});

describe("import batch schema", () => {
  const workout = {
    externalId: "ah-0123456789abcdef",
    performedOn: "2026-11-30",
    startedAt: "2026-11-30T12:30:00.000Z",
    type: "badminton",
    name: "Badminton",
    durationMin: 62.5,
    calories: 455,
  };
  it("accepts a mixed batch", () => {
    expect(
      batch.safeParse({ dailyEnergy: [{ date: "2026-11-30", activeKcal: 500 }], workouts: [workout], weighIns: [{ date: "2026-11-30", weightKg: 80.9 }] }).success,
    ).toBe(true);
  });
  it("rejects empty batches, oversize batches and bad rows", () => {
    expect(batch.safeParse({ dailyEnergy: [], workouts: [], weighIns: [] }).success).toBe(false);
    const big = Array.from({ length: MAX_BATCH + 1 }, () => ({ date: "2026-11-30", activeKcal: 1 }));
    expect(batch.safeParse({ dailyEnergy: big, workouts: [], weighIns: [] }).success).toBe(false);
    expect(batch.safeParse({ dailyEnergy: [], workouts: [{ ...workout, externalId: "evil" }], weighIns: [] }).success).toBe(false);
    expect(batch.safeParse({ dailyEnergy: [{ date: "2026-11-30", activeKcal: 20000 }], workouts: [], weighIns: [] }).success).toBe(false);
    expect(batch.safeParse({ dailyEnergy: [], workouts: [], weighIns: [{ date: "2026-11-30", weightKg: 10 }] }).success).toBe(false);
  });
});
