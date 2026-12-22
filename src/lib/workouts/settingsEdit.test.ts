import { describe, expect, it } from "vitest";
import { DEFAULT_WORKOUT_SETTINGS } from "./settings";
import { addListValue, moveItem, normaliseWorkoutSettings, parseListValue, restChoices, restLabel, REST_CHOICES } from "./settingsEdit";

describe("restChoices", () => {
  it("offers 0:30 to 5:00 plus Off, sorted", () => {
    expect(REST_CHOICES[0]).toBe(0);
    expect(REST_CHOICES).toContain(30);
    expect(REST_CHOICES.at(-1)).toBe(300);
  });
  it("keeps a saved value that isn't on the list, so saving doesn't change it", () => {
    expect(restChoices(100)).toContain(100);
    expect(restChoices(600).at(-1)).toBe(600);
    expect(restChoices(90)).toEqual([...REST_CHOICES]);
  });
  it("labels", () => {
    expect(restLabel(0)).toBe("Off");
    expect(restLabel(90)).toBe("1:30");
    expect(restLabel(300)).toBe("5:00");
  });
});

describe("plate and bar lists", () => {
  it("parses a typed value, comma or dot", () => {
    expect(parseListValue("2,5")).toBe(2.5);
    expect(parseListValue(" 1.25 ")).toBe(1.25);
    expect(parseListValue("abc")).toBeNull();
    expect(parseListValue("")).toBeNull();
  });
  it("adds plates heaviest first, refuses repeats, zero and over-limit", () => {
    expect(addListValue([20, 5], 10, { kind: "plate" })).toEqual({ ok: true, list: [20, 10, 5] });
    expect(addListValue([20, 5], 5, { kind: "plate" })).toEqual({ ok: false, error: "That one is already on the list." });
    expect(addListValue([20], 0, { kind: "plate" }).ok).toBe(false);
    expect(addListValue([20], 101, { kind: "plate" }).ok).toBe(false);
    expect(addListValue(Array.from({ length: 12 }, (_, i) => i + 1), 50, { kind: "plate" }).ok).toBe(false);
  });
  it("adds bars at the end (the first stays the default); a 0 bar is allowed (no bar)", () => {
    expect(addListValue([20, 15], 10, { kind: "bar" })).toEqual({ ok: true, list: [20, 15, 10] });
    expect(addListValue([20], 0, { kind: "bar" })).toEqual({ ok: true, list: [20, 0] });
    expect(addListValue([1, 2, 3, 4, 5, 6], 7, { kind: "bar" }).ok).toBe(false);
  });
});

describe("moveItem", () => {
  it("moves within bounds and leaves the list alone otherwise", () => {
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});

describe("normaliseWorkoutSettings", () => {
  it("sorts and dedupes plates, dedupes bars keeping their order", () => {
    const out = normaliseWorkoutSettings({
      ...DEFAULT_WORKOUT_SETTINGS,
      plates: { kg: [5, 20, 5, 1.25], lb: [10, 45] },
      bars: { kg: [15, 20, 15], lb: [45] },
    });
    expect(out.plates).toEqual({ kg: [20, 5, 1.25], lb: [45, 10] });
    expect(out.bars).toEqual({ kg: [15, 20], lb: [45] });
    expect(out.warmupSteps).toEqual(DEFAULT_WORKOUT_SETTINGS.warmupSteps);
  });
});

describe("warm-up step choices", () => {
  it("0 to 95 in fives, with a saved odd value kept", async () => {
    const { warmupPercentChoices, warmupPercentLabel, WARMUP_REP_CHOICES } = await import("./settingsEdit");
    expect(warmupPercentChoices()).toHaveLength(20);
    expect(warmupPercentChoices().at(-1)).toBe(95);
    expect(warmupPercentChoices(42)).toContain(42);
    expect(warmupPercentLabel(0)).toBe("Empty bar");
    expect(warmupPercentLabel(60)).toBe("60%");
    expect(WARMUP_REP_CHOICES).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });
});
