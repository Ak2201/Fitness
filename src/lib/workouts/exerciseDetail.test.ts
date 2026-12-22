import { describe, expect, it } from "vitest";
import { exerciseRecords, recordSetInYear, recordsSetInYear, setE1RM, toPastSessions, type DetailSession, type DetailSet } from "./exerciseDetail";
import { TRACKING_TYPES } from "./tracking";

const set = (setNumber: number, v: Partial<DetailSet>): DetailSet => ({
  setNumber,
  setType: "normal",
  weightKg: null,
  reps: null,
  durationSeconds: null,
  distanceM: null,
  ...v,
});
const session = (id: string, date: string, sets: DetailSet[]): DetailSession => ({ workoutId: id, workoutName: `W ${id}`, date, startedAt: `${date}T09:00:00Z`, sets });

describe("exerciseRecords: weight and reps", () => {
  const sessions = [
    session("b", "2026-11-10", [set(1, { weightKg: 100, reps: 5 }), set(2, { weightKg: 90, reps: 10 })]),
    session("a", "2026-11-01", [set(1, { weightKg: 140, reps: 3, setType: "warmup" }), set(2, { weightKg: 80, reps: 12 }), set(3, { weightKg: 100, reps: 5 })]),
  ];
  const r = exerciseRecords(sessions, "weight_reps");

  it("heaviest, best e1RM, best set volume and best session volume, with where they were set", () => {
    expect(r.heaviestKg).toMatchObject({ value: 100, workoutId: "a", date: "2026-11-01" }); // first time 100 was reached; a tie isn't a new record
    expect(r.bestE1RM).toMatchObject({ value: 120, workoutId: "b" }); // 90 × 10 → 120
    expect(r.bestSetVolumeKg).toMatchObject({ value: 960, workoutId: "a" }); // 80 × 12 (warm-up 140 × 3 ignored)
    expect(r.bestSessionVolumeKg).toMatchObject({ value: 1460, workoutId: "a", set: null });
    expect(r.mostReps).toBeNull();
    expect(r.longestSeconds).toBeNull();
  });

  it("rep records: heaviest weight for at least N reps, 1–12", () => {
    expect(r.repRecords.map((x) => [x.reps, x.weightKg])).toEqual([
      [1, 100],
      [2, 100],
      [3, 100],
      [4, 100],
      [5, 100],
      [6, 90],
      [7, 90],
      [8, 90],
      [9, 90],
      [10, 90],
      [11, 80],
      [12, 80],
    ]);
    expect(r.repRecords[5]).toMatchObject({ set: { weightKg: 90, reps: 10 }, workoutId: "b" });
  });
});

describe("exerciseRecords: other types", () => {
  it("reps only: most reps and best session reps; no weight records or rep table", () => {
    const r = exerciseRecords([session("a", "2026-11-01", [set(1, { reps: 20 }), set(2, { reps: 15 })])], "bodyweight_reps");
    expect(r.mostReps?.value).toBe(20);
    expect(r.bestSessionReps?.value).toBe(35);
    expect(r.heaviestKg).toBeNull();
    expect(r.repRecords).toEqual([]);
  });

  it("assisted: least assistance (lower is better)", () => {
    const r = exerciseRecords(
      [session("a", "2026-11-01", [set(1, { weightKg: 30, reps: 8 })]), session("b", "2026-11-05", [set(1, { weightKg: 20, reps: 6 })])],
      "assisted_bodyweight",
    );
    expect(r.leastAssistKg).toMatchObject({ value: 20, workoutId: "b" });
    expect(r.heaviestKg).toBeNull();
  });

  it("added weight: heaviest added, set volume and rep table", () => {
    const r = exerciseRecords([session("a", "2026-11-01", [set(1, { weightKg: 10, reps: 8 }), set(2, { weightKg: 0, reps: 12 })])], "weighted_bodyweight");
    expect(r.heaviestKg?.value).toBe(10);
    expect(r.mostReps?.value).toBe(12);
    expect(r.bestSetVolumeKg?.value).toBe(80);
    expect(r.repRecords).toHaveLength(8);
  });

  it("time: longest set and best session time", () => {
    const r = exerciseRecords([session("a", "2026-11-01", [set(1, { durationSeconds: 60 }), set(2, { durationSeconds: 45 })])], "duration");
    expect(r.longestSeconds?.value).toBe(60);
    expect(r.bestSessionSeconds?.value).toBe(105);
    expect(r.bestSessionVolumeKg).toBeNull();
  });

  it("distance and time: longest, best pace, session distance", () => {
    const r = exerciseRecords(
      [
        session("a", "2026-11-01", [set(1, { distanceM: 5000, durationSeconds: 1500 })]),
        session("b", "2026-11-03", [set(1, { distanceM: 3000, durationSeconds: 840 }), set(2, { distanceM: 3000, durationSeconds: 900 })]),
      ],
      "distance_duration",
    );
    expect(r.longestDistanceM).toMatchObject({ value: 5000, workoutId: "a" });
    expect(r.bestPaceSecPerKm).toMatchObject({ value: 280, workoutId: "b" });
    expect(r.bestSessionDistanceM).toMatchObject({ value: 6000, workoutId: "b" });
    expect(r.bestSessionSeconds).toMatchObject({ value: 1740, workoutId: "b" });
  });

  it("weight and distance: heaviest and longest", () => {
    const r = exerciseRecords([session("a", "2026-11-01", [set(1, { weightKg: 40, distanceM: 50 })])], "weight_distance");
    expect(r.heaviestKg?.value).toBe(40);
    expect(r.longestDistanceM?.value).toBe(50);
    expect(r.repRecords).toEqual([]);
  });

  it("no sessions → no records for any type", () => {
    for (const t of TRACKING_TYPES) {
      const r = exerciseRecords([], t);
      expect(Object.entries(r).every(([k, v]) => (k === "repRecords" ? (v as unknown[]).length === 0 : v === null))).toBe(true);
    }
  });
});

describe("toPastSessions / setE1RM", () => {
  it("working sets only, newest first, sessions with none dropped", () => {
    const out = toPastSessions(
      [
        session("a", "2026-11-01", [set(2, { weightKg: 60, reps: 8 }), set(1, { weightKg: 40, reps: 5, setType: "warmup" })]),
        session("b", "2026-11-05", [set(1, { weightKg: 40, reps: 5, setType: "warmup" })]),
        session("c", "2026-11-03", [set(1, { weightKg: 62.5, reps: 8 })]),
      ],
      "weight_reps",
    );
    expect(out.map((s) => s.date)).toEqual(["2026-11-03", "2026-11-01"]);
    expect(out[1].sets).toHaveLength(1);
  });

  it("e1RM only for weight × reps", () => {
    expect(setE1RM("weight_reps", { weightKg: 100, reps: 5, durationSeconds: null, distanceM: null })).toBe(116.7);
    expect(setE1RM("weighted_bodyweight", { weightKg: 100, reps: 5, durationSeconds: null, distanceM: null })).toBeNull();
  });
});

describe("records set this year", () => {
  it("marks records whose date falls in the given year and counts them", () => {
    expect(recordSetInYear("2026-03-01", "2026")).toBe(true);
    expect(recordSetInYear("2025-12-31", "2026")).toBe(false);
    const r = exerciseRecords(
      [
        session("a", "2025-11-01", [set(1, { weightKg: 100, reps: 5 })]),
        session("b", "2026-02-01", [set(1, { weightKg: 80, reps: 12 })]),
      ],
      "weight_reps",
    );
    // heaviest stays 2025; best set volume (960) and session volume are 2026; e1RM: 100×5 ≈ 116.7 vs 80×12 = 112 → 2025.
    expect(r.heaviestKg?.date).toBe("2025-11-01");
    const n = recordsSetInYear(r, "2026");
    expect(n.records).toBe(2);
    expect(n.repRecords).toBe(7); // 6–12 reps at 80 kg
  });
});
