import { describe, expect, it } from "vitest";
import {
  canDo,
  defaultsForPlace,
  EQUIPMENT_ITEMS,
  EXTRA_NEEDS,
  filterLibrary,
  hasEverything,
  markUnavailable,
  missingFor,
  needsFor,
  normaliseItems,
  parseEquipment,
  PLACES,
  sameItems,
  unavailableInPlan,
  type EquipmentItem,
} from "./equipment";
import { EQUIPMENT, EXERCISES } from "./library";

/** Every library exercise whose needs go beyond its own equipment column (the rest need exactly that, or nothing). */
const EXPECTED_EXTRA: Record<string, EquipmentItem[][]> = {
  // Pull-up / dip bar
  "weighted-dip": [["pull_up_bar"], ["dumbbell", "kettlebell", "barbell"]],
  "pull-up": [["pull_up_bar"]],
  "chin-up": [["pull_up_bar"]],
  "weighted-pull-up": [["pull_up_bar"], ["dumbbell", "kettlebell", "barbell"]],
  "hanging-knee-raise": [["pull_up_bar"]],
  "chest-dip": [["pull_up_bar"]],
  "neutral-grip-pull-up": [["pull_up_bar"]],
  "weighted-chin-up": [["pull_up_bar"], ["dumbbell", "kettlebell", "barbell"]],
  "negative-pull-up": [["pull_up_bar"]],
  "dead-hang": [["pull_up_bar"]],
  "hanging-leg-raise": [["pull_up_bar"]],
  "toes-to-bar": [["pull_up_bar"]],
  "inverted-row": [["pull_up_bar", "barbell", "smith_machine"]],
  // Bench
  "barbell-bench-press": [["barbell"], ["bench"]],
  "dumbbell-bench-press": [["dumbbell"], ["bench"]],
  "incline-dumbbell-press": [["dumbbell"], ["bench"]],
  "incline-barbell-bench-press": [["barbell"], ["bench"]],
  "decline-barbell-bench-press": [["barbell"], ["bench"]],
  "decline-dumbbell-press": [["dumbbell"], ["bench"]],
  "smith-machine-bench-press": [["smith_machine"], ["bench"]],
  "smith-machine-incline-press": [["smith_machine"], ["bench"]],
  "close-grip-bench-press": [["barbell"], ["bench"]],
  "seated-dumbbell-shoulder-press": [["dumbbell"], ["bench"]],
  "seated-barbell-shoulder-press": [["barbell"], ["bench"]],
  "one-arm-dumbbell-row": [["dumbbell"], ["bench"]],
  "chest-supported-row": [["dumbbell"], ["bench"]],
  "seal-row": [["barbell"], ["bench"]],
  "barbell-hip-thrust": [["barbell"], ["bench"]],
  "dumbbell-hip-thrust": [["dumbbell"], ["bench"]],
  "smith-machine-hip-thrust": [["smith_machine"], ["bench"]],
  "dumbbell-fly": [["dumbbell"], ["bench"]],
  "incline-dumbbell-fly": [["dumbbell"], ["bench"]],
  "dumbbell-pullover": [["dumbbell"], ["bench"]],
  "incline-dumbbell-curl": [["dumbbell"], ["bench"]],
  "spider-curl": [["dumbbell"], ["bench"]],
  "skull-crusher": [["barbell"], ["bench"]],
  "dumbbell-skull-crusher": [["dumbbell"], ["bench"]],
  "dumbbell-leg-curl": [["dumbbell"], ["bench"]],
  "decline-crunch": [["bench"]],
  // A gym station (back-extension bench, glute-ham developer, ropes)
  "back-extension": [["machine"]],
  "weighted-back-extension": [["machine"]],
  "glute-ham-raise": [["machine"]],
  "battle-ropes": [["machine"]],
  // Extra load on a bodyweight move
  "weighted-push-up": [["dumbbell", "kettlebell", "barbell"]],
};

describe("equipment needs", () => {
  it("classifies every library exercise (all of them, not only the plan builder's)", () => {
    expect(EXERCISES.length).toBeGreaterThan(200);
    const extra = new Set(Object.keys(EXPECTED_EXTRA));
    for (const e of EXERCISES) {
      const own: EquipmentItem[][] = e.equipment === "bodyweight" ? [] : [[e.equipment as EquipmentItem]];
      const expected = EXPECTED_EXTRA[e.slug] ?? own;
      expect(needsFor(e), e.slug).toEqual(expected);
      extra.delete(e.slug);
    }
    expect([...extra], "expected entries that aren't library slugs").toEqual([]);
  });

  it("every slug in the needs table is a library exercise", () => {
    const slugs = new Set(EXERCISES.map((e) => e.slug));
    expect(Object.keys(EXTRA_NEEDS).filter((s) => !slugs.has(s))).toEqual([]);
  });

  it("every library equipment value except bodyweight is a settings item", () => {
    for (const eq of EQUIPMENT) if (eq !== "bodyweight") expect(EQUIPMENT_ITEMS).toContain(eq);
  });

  it("a big gym can do every library exercise; bodyweight only can do the plain bodyweight ones", () => {
    const all = defaultsForPlace("big_gym");
    expect(EXERCISES.every((e) => canDo(e, all))).toBe(true);
    const none = defaultsForPlace("bodyweight");
    expect(canDo({ slug: "push-up", equipment: "bodyweight" }, none)).toBe(true);
    expect(canDo({ slug: "bench-dip", equipment: "bodyweight" }, none)).toBe(true); // a chair works
    expect(canDo({ slug: "pull-up", equipment: "bodyweight" }, none)).toBe(false);
    expect(canDo({ slug: "pull-up", equipment: "bodyweight" }, ["pull_up_bar"])).toBe(true);
    expect(canDo({ slug: "dumbbell-bench-press", equipment: "dumbbell" }, ["dumbbell"])).toBe(false);
    expect(canDo({ slug: "dumbbell-bench-press", equipment: "dumbbell" }, ["dumbbell", "bench"])).toBe(true);
    expect(canDo({ slug: "inverted-row", equipment: "bodyweight" }, ["barbell"])).toBe(true);
  });

  it("unknown equipment (a custom exercise) never blocks", () => {
    expect(canDo({ slug: "custom-abc", equipment: "sled" }, [])).toBe(true);
    expect(needsFor({ slug: "custom-abc", equipment: "sled" })).toEqual([]);
  });

  it("missingFor names one item per unmet need", () => {
    expect(missingFor({ slug: "weighted-pull-up", equipment: "bodyweight" }, ["dumbbell"])).toEqual(["pull_up_bar"]);
    expect(missingFor({ slug: "barbell-bench-press", equipment: "barbell" }, [])).toEqual(["barbell", "bench"]);
    expect(missingFor({ slug: "push-up", equipment: "bodyweight" }, [])).toEqual([]);
  });

  it("filterLibrary keeps order and only what you can do", () => {
    const lib = EXERCISES.slice(0, 30);
    const home = filterLibrary(lib, defaultsForPlace("home_gym"));
    expect(home.map((e) => e.slug)).toEqual(lib.filter((e) => canDo(e, defaultsForPlace("home_gym"))).map((e) => e.slug));
    expect(home.some((e) => e.equipment === "machine")).toBe(false);
  });
});

describe("places and items", () => {
  it("place defaults are fixed", () => {
    expect(PLACES).toEqual(["big_gym", "small_gym", "home_gym", "bodyweight"]);
    expect(defaultsForPlace("big_gym")).toEqual([...EQUIPMENT_ITEMS]);
    expect(defaultsForPlace("small_gym")).toEqual(["barbell", "dumbbell", "machine", "cable", "kettlebell", "pull_up_bar", "bench"]);
    expect(defaultsForPlace("home_gym")).toEqual(["barbell", "dumbbell", "kettlebell", "pull_up_bar", "bench", "bands"]);
    expect(defaultsForPlace("bodyweight")).toEqual([]);
    expect(hasEverything(defaultsForPlace("big_gym"))).toBe(true);
    expect(hasEverything(defaultsForPlace("small_gym"))).toBe(false);
  });

  it("normaliseItems drops unknown and repeated items and uses a fixed order", () => {
    expect(normaliseItems(["bench", "rocket", "barbell", "bench", 5])).toEqual(["barbell", "bench"]);
    expect(sameItems(["bench", "barbell"], ["barbell", "bench"])).toBe(true);
    expect(sameItems(["bench"], ["barbell", "bench"])).toBe(false);
  });

  it("parseEquipment is lenient: missing or bad → big gym with everything", () => {
    const everything = { place: "big_gym", items: [...EQUIPMENT_ITEMS] };
    for (const raw of [undefined, null, 5, "gym", [], {}]) expect(parseEquipment(raw)).toEqual(everything);
    expect(parseEquipment({ place: "home_gym" })).toEqual({ place: "home_gym", items: defaultsForPlace("home_gym") });
    expect(parseEquipment({ place: "moon", items: ["bench"] })).toEqual({ place: "big_gym", items: ["bench"] });
    expect(parseEquipment({ place: "small_gym", items: ["bench", "laser"] })).toEqual({ place: "small_gym", items: ["bench"] });
    expect(parseEquipment({ place: "bodyweight", items: [] })).toEqual({ place: "bodyweight", items: [] });
  });

  it("markUnavailable flags library rows you can't do, never your own exercises", () => {
    const rows = [
      { slug: "leg-press", equipment: "machine" },
      { slug: "push-up", equipment: "bodyweight" },
      { slug: "custom-1", equipment: "machine", custom: true },
    ];
    expect(markUnavailable(rows, [])).toEqual([{ slug: "leg-press", equipment: "machine", unavailable: true }, rows[1], rows[2]]);
    expect(markUnavailable(rows, defaultsForPlace("big_gym"))).toEqual(rows);
  });
});

describe("unavailableInPlan", () => {
  const lookup = (slug: string) => EXERCISES.find((e) => e.slug === slug);
  it("lists plan exercises you can't do, once each, skipping unknown slugs", () => {
    const slugs = ["leg-press", "push-up", "leg-press", "custom-1", "pull-up"];
    expect(unavailableInPlan(slugs, [], lookup)).toEqual(["leg-press", "pull-up"]);
    expect(unavailableInPlan(slugs, ["machine", "pull_up_bar"], lookup)).toEqual([]);
    expect(unavailableInPlan(slugs, defaultsForPlace("big_gym"), lookup)).toEqual([]);
  });
});
