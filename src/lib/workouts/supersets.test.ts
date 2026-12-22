import { describe, expect, it } from "vitest";
import { lowestFreeGroup, nextSupersetMember, planSuperset, ungroupOrder } from "./supersets";

const list = (...groups: (number | null)[]) => groups.map((group, i) => ({ id: String.fromCharCode(97 + i), group }));

describe("planSuperset", () => {
  it("groups the exercise with any picked ones and moves them next to it", () => {
    const r = planSuperset(list(null, null, null, null), "a", ["d"]);
    expect(r).toEqual({ ok: true, order: ["a", "d", "b", "c"], changes: [{ id: "a", group: 1 }, { id: "d", group: 1 }] });
  });

  it("the block lands where its first member was, members keep their order", () => {
    const r = planSuperset(list(null, null, null, null, null), "d", ["b", "e"]);
    expect(r).toMatchObject({ ok: true, order: ["a", "b", "d", "e", "c"] });
  });

  it("adds to the exercise's own superset, keeping its members", () => {
    const r = planSuperset(list(1, 1, null, null), "a", ["d"]);
    expect(r).toEqual({ ok: true, order: ["a", "b", "d", "c"], changes: [{ id: "d", group: 1 }] });
  });

  it("joins a picked exercise's superset when the exercise has none", () => {
    const r = planSuperset(list(null, 2, 2), "a", ["c"]);
    expect(r).toEqual({ ok: true, order: ["a", "b", "c"], changes: [{ id: "a", group: 2 }] });
  });

  it("takes a picked exercise out of another superset and dissolves a group left with one member", () => {
    const r = planSuperset(list(1, 1, 2, 2), "a", ["c"]);
    expect(r).toMatchObject({ ok: true, order: ["a", "b", "c", "d"] });
    if (!r.ok) throw new Error();
    expect(r.changes).toEqual([{ id: "c", group: 1 }, { id: "d", group: null }]);
  });

  it("uses the lowest free group number (the database allows 1–15)", () => {
    expect(planSuperset(list(1, 1, 3, 3, null, null), "e", ["f"])).toMatchObject({ ok: true, changes: [{ id: "e", group: 2 }, { id: "f", group: 2 }] });
    expect(lowestFreeGroup([1, 2, null])).toBe(3);
    expect(lowestFreeGroup(Array.from({ length: 15 }, (_, i) => i + 1))).toBeNull();
  });

  it("refuses unknown ids, an empty pick and a 16th superset", () => {
    expect(planSuperset(list(null, null), "z", ["a"])).toMatchObject({ ok: false });
    expect(planSuperset(list(null, null), "a", ["z"])).toMatchObject({ ok: false, error: "The exercise list changed. Please try again." });
    expect(planSuperset(list(null, null), "a", ["a"])).toMatchObject({ ok: false, error: "Pick at least one exercise." });
    const full = [...Array.from({ length: 30 }, (_, i) => ({ id: `g${i}`, group: (i % 15) + 1 })), { id: "x", group: null }, { id: "y", group: null }];
    expect(planSuperset(full, "x", ["y"])).toMatchObject({ ok: false, error: "That's the most supersets one workout can hold." });
  });

  it("ignores repeats of the same id", () => {
    expect(planSuperset(list(null, null, null), "a", ["c", "c"])).toMatchObject({ ok: true, order: ["a", "c", "b"] });
  });
});

describe("nextSupersetMember", () => {
  it("goes to the next member with a set left, wrapping to the start", () => {
    expect(nextSupersetMember([true, true, true], 0)).toBe(1);
    expect(nextSupersetMember([true, true, true], 2)).toBe(0);
    expect(nextSupersetMember([true, false, true], 0)).toBe(2);
    expect(nextSupersetMember([false, false, true], 2)).toBeNull();
    expect(nextSupersetMember([true], 0)).toBeNull();
  });
});

describe("ungroupOrder", () => {
  it("moves an exercise taken from the middle of a superset to just after it", () => {
    expect(ungroupOrder(list(1, 1, 1, null), "b")).toEqual(["a", "c", "b", "d"]);
  });
  it("leaves the order alone at either end, outside a group, or for unknown ids", () => {
    expect(ungroupOrder(list(1, 1, 1), "a")).toBeNull();
    expect(ungroupOrder(list(1, 1, 1), "c")).toBeNull();
    expect(ungroupOrder(list(null, 1, 1), "a")).toBeNull();
    expect(ungroupOrder(list(1, 1), "z")).toBeNull();
  });
});
