import { describe, expect, it } from "vitest";
import { editWorkoutSchema } from "./workout";

const ok = { workoutId: "22222222-2222-4222-8222-222222222222", name: " Push day ", date: "2027-01-20", startTime: "07:05", durationMinutes: 65 };

describe("editWorkoutSchema", () => {
  it("accepts and trims a valid edit", () => {
    expect(editWorkoutSchema.parse(ok)).toEqual({ ...ok, name: "Push day", notes: "" });
  });

  it("rejects bad names, dates, times and durations", () => {
    for (const bad of [
      { name: "  " },
      { name: "x".repeat(41) },
      { date: "2027-02-30" },
      { date: "20-01-2027" },
      { date: "1999-12-31" },
      { startTime: "24:00" },
      { startTime: "7:05" },
      { durationMinutes: 0 },
      { durationMinutes: 1441 },
      { durationMinutes: 1.5 },
      { notes: "x".repeat(501) },
    ]) {
      expect(editWorkoutSchema.safeParse({ ...ok, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("takes an optional place: trimmed, empty clears it, over 60 characters is refused", () => {
    expect(editWorkoutSchema.parse({ ...ok, place: "  Home  gym " }).place).toBe("Home gym");
    expect(editWorkoutSchema.parse({ ...ok, place: "" }).place).toBeNull();
    expect(editWorkoutSchema.parse(ok).place).toBeUndefined();
    expect(editWorkoutSchema.safeParse({ ...ok, place: "x".repeat(61) }).success).toBe(false);
  });
});
