import { describe, expect, it } from "vitest";
import { keptAvoided, swapAvoidedPlanned } from "./avoidSwap";
import { EXERCISES, EXERCISES_BY_SLUG, type Exercise } from "./library";
import { plateauAlternatives } from "./plateau";

const planned = (slugs: string[]) =>
  slugs.map((exercise_slug, i) => ({ exercise_slug, position: i, sets: 3 + i, rep_min: 6, rep_max: 10, rest_seconds: 120 + i }));

describe("swapAvoidedPlanned", () => {
  it("leaves the session alone when nothing is avoided", () => {
    const p = planned(["barbell-back-squat", "barbell-bench-press"]);
    expect(swapAvoidedPlanned(p, [])).toEqual({ planned: p, swaps: [], kept: [] });
  });

  it("swaps an avoided exercise for the first suggested alternative, keeping sets, reps, rest and position", () => {
    const p = planned(["barbell-bench-press", "barbell-back-squat"]);
    const expected = plateauAlternatives("barbell-back-squat", ["barbell-back-squat"], ["barbell-bench-press"])[0].slug;
    const r = swapAvoidedPlanned(p, ["barbell-back-squat"]);
    expect(r.planned[0]).toEqual(p[0]);
    expect(r.planned[1]).toEqual({ ...p[1], exercise_slug: expected });
    expect(r.swaps).toEqual([{ from: "barbell-back-squat", to: expected }]);
    expect(r.kept).toEqual([]);
    const sq = EXERCISES_BY_SLUG.get("barbell-back-squat")!;
    const to = EXERCISES_BY_SLUG.get(expected)!;
    expect([to.primaryMuscle, to.pattern, to.trackingType]).toEqual([sq.primaryMuscle, sq.pattern, sq.trackingType]);
  });

  it("never picks another avoided exercise or one already in the session", () => {
    const first = plateauAlternatives("barbell-back-squat", [], [])[0].slug;
    const r = swapAvoidedPlanned(planned(["barbell-back-squat", first]), ["barbell-back-squat"]);
    expect(r.planned[1].exercise_slug).toBe(first);
    expect(r.planned[0].exercise_slug).not.toBe(first);
    const r2 = swapAvoidedPlanned(planned(["barbell-back-squat"]), ["barbell-back-squat", first]);
    expect(r2.planned[0].exercise_slug).not.toBe(first);
    expect(r2.planned[0].exercise_slug).not.toBe("barbell-back-squat");
  });

  it("two avoided exercises never get the same replacement", () => {
    // Both squat variations share muscle and pattern, so they compete for the same alternatives.
    const r = swapAvoidedPlanned(planned(["barbell-back-squat", "front-squat"]), ["barbell-back-squat", "front-squat"]);
    const slugs = r.planned.map((p) => p.exercise_slug);
    expect(new Set(slugs).size).toBe(2);
    expect(slugs).not.toContain("barbell-back-squat");
    expect(slugs).not.toContain("front-squat");
    expect(r.swaps).toHaveLength(2);
  });

  it("prefers an alternative with the same tracking type", () => {
    const lib: Exercise[] = [
      EXERCISES_BY_SLUG.get("barbell-back-squat")!,
      { ...EXERCISES_BY_SLUG.get("bodyweight-squat")!, equipment: "bodyweight" },
      EXERCISES_BY_SLUG.get("leg-press")!,
    ];
    // Different equipment comes first in the alternatives list, but bodyweight squats track reps only.
    const r = swapAvoidedPlanned(planned(["barbell-back-squat"]), ["barbell-back-squat"], lib);
    expect(r.planned[0].exercise_slug).toBe("leg-press");
  });

  it("falls back to another tracking type when that's the only option", () => {
    const lib: Exercise[] = [EXERCISES_BY_SLUG.get("barbell-back-squat")!, EXERCISES_BY_SLUG.get("bodyweight-squat")!];
    expect(swapAvoidedPlanned(planned(["barbell-back-squat"]), ["barbell-back-squat"], lib).planned[0].exercise_slug).toBe("bodyweight-squat");
  });

  it("keeps an avoided exercise (and reports it) when no alternative exists", () => {
    const lib = EXERCISES.filter((e) => e.slug === "barbell-back-squat");
    const p = planned(["barbell-back-squat", "custom-abc"]);
    const r = swapAvoidedPlanned(p, ["barbell-back-squat", "custom-abc"], lib);
    expect(r.planned).toEqual(p);
    expect(r.kept).toEqual(["barbell-back-squat", "custom-abc"]);
    expect(r.swaps).toEqual([]);
  });
});

describe("keptAvoided", () => {
  it("lists exercises of the workout that came from the plan session and are still on the avoid list", () => {
    expect(keptAvoided({ workoutSlugs: ["a", "b", "c"], sessionSlugs: ["a", "b"], avoid: ["b", "c"] })).toEqual(["b"]);
    expect(keptAvoided({ workoutSlugs: ["a"], sessionSlugs: ["a"], avoid: [] })).toEqual([]);
  });
});
