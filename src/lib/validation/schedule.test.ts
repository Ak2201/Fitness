import { describe, expect, it } from "vitest";
import { normalizeDays, scheduleSchema } from "./schedule";

describe("scheduleSchema", () => {
  const ok = { gymDays: [1, 3, 5], cardioTypes: ["badminton" as const], cardioDays: { badminton: [6, 7] } };
  it("accepts gym days and per-type cardio days", () => {
    expect(scheduleSchema.safeParse(ok).success).toBe(true);
    expect(scheduleSchema.safeParse({ ...ok, cardioDays: {} }).success).toBe(true);
  });
  it("rejects no gym days, duplicates, out-of-range days and days for an unselected type", () => {
    expect(scheduleSchema.safeParse({ ...ok, gymDays: [] }).success).toBe(false);
    expect(scheduleSchema.safeParse({ ...ok, gymDays: [1, 1] }).success).toBe(false);
    expect(scheduleSchema.safeParse({ ...ok, gymDays: [0] }).success).toBe(false);
    expect(scheduleSchema.safeParse({ ...ok, cardioDays: { running: [1] } }).success).toBe(false);
  });
  it("normalizes days for storage", () => {
    expect(normalizeDays([7, 1, 3, 1])).toEqual([1, 3, 7]);
  });
});
