import { describe, expect, it } from "vitest";
import { describeRoutineSet, setToText, textToSet } from "./routineForm";
import { emptyRoutineSet } from "./routines";

const KG = { weight: "kg", distance: "km" } as const;
const LB = { weight: "lb", distance: "mi" } as const;
const blank = { type: "normal" as const, weight: "", reps: "", duration: "", distance: "" };
const set = (o: Partial<ReturnType<typeof emptyRoutineSet>>) => ({ ...emptyRoutineSet(o.type ?? "normal"), ...o });

describe("routine editor set text", () => {
  it("empty boxes mean automatic targets", () => {
    expect(textToSet("weight_reps", blank, KG)).toEqual({ ok: true, set: set({}) });
  });
  it("reads fixed reps, rep ranges, weights in the user's unit, times and distances", () => {
    expect(textToSet("weight_reps", { ...blank, weight: "135", reps: "8-12" }, LB)).toEqual({ ok: true, set: set({ weightKg: 61.23, repMin: 8, repMax: 12 }) });
    expect(textToSet("weight_reps", { ...blank, type: "warmup", weight: "40", reps: "10" }, KG)).toEqual({ ok: true, set: set({ type: "warmup", weightKg: 40, reps: 10 }) });
    expect(textToSet("duration", { ...blank, duration: "1:30", weight: "20" }, KG)).toEqual({ ok: true, set: set({ durationSeconds: 90 }) });
    expect(textToSet("distance_duration", { ...blank, distance: "5" }, KG)).toEqual({ ok: true, set: set({ distanceM: 5000 }) });
  });
  it("explains bad input", () => {
    expect(textToSet("weight_reps", { ...blank, reps: "12-8" }, KG)).toEqual({ ok: false, error: "Use a rep range like 8-12 (1 to 50)" });
    expect(textToSet("weight_reps", { ...blank, reps: "lots" }, KG).ok).toBe(false);
    expect(textToSet("weight_reps", { ...blank, weight: "-5" }, KG).ok).toBe(false);
    expect(textToSet("duration", { ...blank, duration: "abc" }, KG).ok).toBe(false);
  });
  it("round-trips stored sets to text", () => {
    expect(setToText("weight_reps", set({ weightKg: 61.23, repMin: 8, repMax: 12 }), LB)).toEqual({ ...blank, weight: "135", reps: "8-12" });
    expect(setToText("distance_duration", set({ distanceM: 1609.34, durationSeconds: 600 }), LB)).toEqual({ ...blank, distance: "1", duration: "10:00" });
  });
  it("describes sets for the routine page", () => {
    expect(describeRoutineSet("weight_reps", set({}), KG)).toBe("Auto");
    expect(describeRoutineSet("weight_reps", set({ repMin: 8, repMax: 12 }), KG)).toBe("8–12 reps");
    expect(describeRoutineSet("weight_reps", set({ weightKg: 60, repMin: 8, repMax: 12 }), KG)).toBe("60 kg × 8–12 reps");
    expect(describeRoutineSet("weight_reps", set({ weightKg: 60, reps: 5 }), KG)).toBe("60 kg × 5");
    expect(describeRoutineSet("assisted_bodyweight", set({ weightKg: 20 }), KG)).toBe("−20 kg");
    expect(describeRoutineSet("duration", set({ durationSeconds: 60 }), KG)).toBe("1:00");
  });
});
