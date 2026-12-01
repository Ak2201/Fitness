import { describe, expect, it } from "vitest";
import { appleTypeKey, normalizeShortcutWorkouts, parseStart } from "./shortcutSync";

describe("appleTypeKey", () => {
  it("accepts the names Shortcuts shows and Apple's identifiers", () => {
    expect(appleTypeKey("Traditional Strength Training")).toBe("TraditionalStrengthTraining");
    expect(appleTypeKey("high intensity interval training")).toBe("HighIntensityIntervalTraining");
    expect(appleTypeKey("HKWorkoutActivityTypeBadminton")).toBe("Badminton");
    expect(appleTypeKey("Running")).toBe("Running");
  });
});

describe("parseStart", () => {
  it("reads ISO 8601 with offset or Z, rejects other formats", () => {
    expect(parseStart("2026-12-02T07:00:00+05:30")?.toISOString()).toBe("2026-12-02T01:30:00.000Z");
    expect(parseStart("2026-12-02T01:30:00Z")?.toISOString()).toBe("2026-12-02T01:30:00.000Z");
    expect(parseStart("2 Dec 2026 at 7:00 AM")).toBeNull();
    expect(parseStart("")).toBeNull();
  });
});

describe("normalizeShortcutWorkouts", () => {
  const run = { type: "Running", start: "2026-12-02T06:30:00+05:30", minutes: 31.26, kcal: 302.44 };

  it("maps type, dates in the user's zone, rounds, and estimates nothing when Apple sends kcal", () => {
    const { rows, skipped } = normalizeShortcutWorkouts([run], "Asia/Kolkata");
    expect(skipped).toBe(0);
    expect(rows[0]).toMatchObject({ type: "running", name: "Running", performedOn: "2026-12-02", durationMin: 31.3, calories: 302.4, startedAt: "2026-12-02T01:00:00.000Z" });
    expect(rows[0].externalId).toMatch(/^ah-[0-9a-f]{16}$/);
  });

  it("uses the user's date, not UTC, for early-morning workouts", () => {
    const { rows } = normalizeShortcutWorkouts([{ ...run, start: "2026-12-02T04:00:00+05:30" }], "Asia/Kolkata");
    expect(rows[0].performedOn).toBe("2026-12-02");
  });

  it("gives the same id on every run and drops duplicates within one request", () => {
    const a = normalizeShortcutWorkouts([run, { ...run, start: "2026-12-02T06:30:40+05:30" }], "UTC");
    const b = normalizeShortcutWorkouts([run], "UTC");
    expect(a.rows).toHaveLength(1);
    expect(a.rows[0].externalId).toBe(b.rows[0].externalId);
  });

  it("leaves calories for the database to estimate when Apple sent none, and maps unknown types to other", () => {
    const { rows } = normalizeShortcutWorkouts([{ type: "Archery", start: "2026-12-01T18:00:00Z", minutes: 40, kcal: null }], "UTC");
    expect(rows[0]).toMatchObject({ type: "other", calories: null, name: "Archery" });
    expect(rows[0].met).toBeGreaterThan(1);
  });

  it("skips workouts whose start can't be read", () => {
    expect(normalizeShortcutWorkouts([{ ...run, start: "yesterday" }], "UTC")).toEqual({ rows: [], skipped: 1 });
  });
});
