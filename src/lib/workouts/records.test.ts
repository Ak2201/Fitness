import { describe, expect, it } from "vitest";
import { bestsFrom, EMPTY_BESTS, markRecords } from "./records";

type T = "normal" | "warmup" | "drop" | "failure";
const set = (weightKg: number, reps: number, setType: T = "normal") => ({ weightKg, reps, setType });

describe("bestsFrom", () => {
  it("heaviest weight, best estimated 1RM and best single-set volume from working sets", () => {
    expect(bestsFrom([set(100, 5), set(90, 10), set(120, 1, "warmup")])).toEqual({ ...EMPTY_BESTS, heaviestKg: 100, bestE1RM: 120, bestSetVolume: 900 });
  });
  it("nothing logged → nulls", () => {
    expect(bestsFrom([])).toEqual(EMPTY_BESTS);
  });
  it("bodyweight reps: most reps only", () => {
    expect(bestsFrom([{ weightKg: null, reps: 12, setType: "normal" }, { weightKg: null, reps: 15, setType: "normal" }], "bodyweight_reps")).toEqual({ ...EMPTY_BESTS, mostReps: 15 });
  });
  it("weighted bodyweight: heaviest added weight, set volume and most reps; no e1RM", () => {
    expect(bestsFrom([set(10, 8), set(20, 5)], "weighted_bodyweight")).toEqual({ ...EMPTY_BESTS, heaviestKg: 20, bestSetVolume: 100, mostReps: 8 });
  });
  it("assisted: least assistance wins", () => {
    expect(bestsFrom([set(30, 8), set(20, 6), set(10, 0)], "assisted_bodyweight")).toEqual({ ...EMPTY_BESTS, leastAssistKg: 20, mostReps: 8 });
  });
  it("duration: longest time", () => {
    const s = (d: number) => ({ weightKg: null, reps: null, durationSeconds: d, setType: "normal" as const });
    expect(bestsFrom([s(60), s(95), s(30)], "duration")).toEqual({ ...EMPTY_BESTS, longestSeconds: 95 });
  });
  it("distance and time: longest distance, longest time and best pace", () => {
    const run = (m: number, sec: number) => ({ weightKg: null, reps: null, distanceM: m, durationSeconds: sec, setType: "normal" as const });
    expect(bestsFrom([run(5000, 1500), run(3000, 840)], "distance_duration")).toEqual({
      ...EMPTY_BESTS,
      longestDistanceM: 5000,
      longestSeconds: 1500,
      bestPaceSecPerKm: 280,
    });
  });
  it("weight and distance: heaviest and furthest", () => {
    const carry = (kg: number, m: number) => ({ weightKg: kg, reps: null, distanceM: m, setType: "normal" as const });
    expect(bestsFrom([carry(40, 50), carry(50, 30)], "weight_distance")).toEqual({ ...EMPTY_BESTS, heaviestKg: 50, longestDistanceM: 50 });
  });
});

describe("markRecords", () => {
  const prev = { ...EMPTY_BESTS, heaviestKg: 100, bestE1RM: 116.7, bestSetVolume: 600 };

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
    expect(markRecords([set(50, 5)], EMPTY_BESTS)).toEqual([[]]);
  });

  it("assisted: less help is a record; more help isn't", () => {
    const was = { ...EMPTY_BESTS, leastAssistKg: 30, mostReps: 8 };
    expect(markRecords([set(25, 6), set(35, 9)], was, "assisted_bodyweight")).toEqual([["assist"], ["reps"]]);
  });

  it("duration and distance records", () => {
    expect(markRecords([{ weightKg: null, reps: null, durationSeconds: 70, setType: "normal" }], { ...EMPTY_BESTS, longestSeconds: 60 }, "duration")).toEqual([["duration"]]);
    const run = { weightKg: null, reps: null, distanceM: 5000, durationSeconds: 1400, setType: "normal" as const };
    expect(markRecords([run], { ...EMPTY_BESTS, longestDistanceM: 5000, longestSeconds: 1500, bestPaceSecPerKm: 300 }, "distance_duration")).toEqual([["pace"]]);
  });
});
