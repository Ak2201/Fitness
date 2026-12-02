import { describe, expect, it } from "vitest";
import { nextSet, type NextSet } from "./next";
import type { WatchExercise, WatchSet } from "./view";

const set = (n: number, over: Partial<WatchSet> = {}): WatchSet => ({ setNumber: n, setType: "normal", target: { weightKg: 60, reps: 8, durationSeconds: null, distanceM: null }, previous: null, saved: null, ...over });
const ex = (slug: string, position: number, sets: WatchSet[], over: Partial<WatchExercise> = {}): WatchExercise => ({
  slug,
  name: slug[0].toUpperCase() + slug.slice(1),
  trackingType: "weight_reps",
  position,
  restSeconds: 90,
  supersetGroup: null,
  repMin: 6,
  repMax: 10,
  note: null,
  sets,
  ...over,
});
const done = { weightKg: 60, reps: 8, durationSeconds: null, distanceM: null };
const kg = { weight: "kg", distance: "km" } as const;

describe("nextSet", () => {
  it("is the first set not logged, with its label, target and the exercise's rest", () => {
    const n = nextSet([ex("bench", 1, [set(1, { setType: "warmup", target: { weightKg: 40, reps: 10, durationSeconds: null, distanceM: null } }), set(2), set(3)])], kg) as NextSet;
    expect(n).toMatchObject({ exerciseSlug: "bench", setNumber: 1, label: "W", restSeconds: 90, values: { weightKg: 40, reps: 10 } });
    expect(n.message).toBe("Bench · warm-up\n40 kg × 10");
  });

  it("counts working sets for the label and says how many there are", () => {
    const n = nextSet([ex("bench", 1, [set(1, { setType: "warmup", saved: done }), set(2, { saved: done }), set(3)])], kg) as NextSet;
    expect(n).toMatchObject({ setNumber: 3, label: "2" });
    expect(n.message).toBe("Bench · set 2 of 2\n60 kg × 8");
  });

  it("moves to the next exercise, and shows weights in pounds when that's the unit", () => {
    const n = nextSet([ex("bench", 1, [set(1, { saved: done })]), ex("row", 2, [set(1, { target: { weightKg: 61.23, reps: 10, durationSeconds: null, distanceM: null } })])], { weight: "lb", distance: "mi" }) as NextSet;
    expect(n.exerciseSlug).toBe("row");
    expect(n.message).toBe("Row · set 1 of 1\n135 lb × 10");
  });

  it("without a target, uses last time's set, then the set before; with nothing, it can't be logged from the watch", () => {
    const prev = nextSet([ex("bench", 1, [set(1, { target: null, previous: { weightKg: 55, reps: 9, durationSeconds: null, distanceM: null } })])], kg) as NextSet;
    expect(prev.values).toEqual({ weightKg: 55, reps: 9, durationSeconds: null, distanceM: null });
    const before = nextSet([ex("bench", 1, [set(1, { saved: { ...done, weightKg: 62.5 } }), set(2, { target: null })])], kg) as NextSet;
    expect(before.values?.weightKg).toBe(62.5);
    const none = nextSet([ex("bench", 1, [set(1, { target: null })])], kg) as NextSet;
    expect(none.values).toBeNull();
    expect(none.message).toBe("Bench · set 1 of 1\nNo target yet: log this set on your phone.");
  });

  it("in a superset, alternates exercises and only rests after the last one of the round", () => {
    const g = { supersetGroup: 1 };
    const list = [ex("bench", 1, [set(1, { saved: done }), set(2)], g), ex("row", 2, [set(1), set(2)], g), ex("curl", 3, [set(1)])];
    const n = nextSet(list, kg) as NextSet;
    expect(n).toMatchObject({ exerciseSlug: "row", setNumber: 1, restSeconds: 90 });
    const first = nextSet([ex("bench", 1, [set(1), set(2)], g), ex("row", 2, [set(1), set(2)], g)], kg) as NextSet;
    expect(first).toMatchObject({ exerciseSlug: "bench", restSeconds: 0 });
  });

  it("bodyweight and timed sets read naturally", () => {
    const pull = nextSet([ex("pullup", 1, [set(1, { target: { weightKg: null, reps: 8, durationSeconds: null, distanceM: null } })], { trackingType: "bodyweight_reps" })], kg) as NextSet;
    expect(pull.message).toBe("Pullup · set 1 of 1\n8 reps");
    const plank = nextSet([ex("plank", 1, [set(1, { target: { weightKg: null, reps: null, durationSeconds: 60, distanceM: null } })], { trackingType: "duration" })], kg) as NextSet;
    expect(plank.message).toBe("Plank · set 1 of 1\n1:00");
  });

  it("is null when every set is logged", () => {
    expect(nextSet([ex("bench", 1, [set(1, { saved: done })])], kg)).toBeNull();
  });
});
