import { describe, expect, it } from "vitest";
import { bestsFrom, markRecords } from "./records";

const set = (weightKg: number, reps: number, setType: "normal" | "warmup" | "drop" | "failure" = "normal") => ({ weightKg, reps, setType });

describe("bestsFrom", () => {
  it("heaviest weight, best estimated 1RM and best single-set volume from working sets", () => {
    expect(bestsFrom([set(100, 5), set(90, 10), set(120, 1, "warmup")])).toEqual({ heaviestKg: 100, bestE1RM: 120, bestSetVolume: 900 });
  });
  it("nothing logged → nulls", () => {
    expect(bestsFrom([])).toEqual({ heaviestKg: null, bestE1RM: null, bestSetVolume: null });
  });
});

describe("markRecords", () => {
  const prev = { heaviestKg: 100, bestE1RM: 116.7, bestSetVolume: 600 };

  it("flags each kind of record a set beats", () => {
    expect(markRecords([set(102.5, 3)], prev)).toEqual([["weight"]]);
    expect(markRecords([set(95, 8)], prev)).toEqual([["e1rm", "volume"]]); // e1RM 120.3, volume 760
    expect(markRecords([set(80, 5)], prev)).toEqual([[]]);
  });

  it("later sets must beat earlier sets in the same workout too", () => {
    expect(markRecords([set(102.5, 3), set(102.5, 3)], prev)).toEqual([["weight"], []]);
  });

  it("warm-ups, 0-rep sets and first-ever sessions don't count", () => {
    expect(markRecords([set(150, 5, "warmup"), set(150, 0)], prev)).toEqual([[], []]);
    expect(markRecords([set(50, 5)], undefined)).toEqual([[]]);
    expect(markRecords([set(50, 5)], { heaviestKg: null, bestE1RM: null, bestSetVolume: null })).toEqual([[]]);
  });
});
