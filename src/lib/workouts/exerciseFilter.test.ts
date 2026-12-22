import { describe, expect, it } from "vitest";
import { exerciseFacets, filterExercises, type FilterableExercise } from "./exerciseFilter";

const list: FilterableExercise[] = [
  { slug: "barbell-bench-press", name: "Barbell Bench Press", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "barbell" },
  { slug: "dumbbell-fly", name: "Dumbbell Fly", primaryMuscle: "chest", equipment: "dumbbell" },
  { slug: "cable-triceps-pushdown", name: "Cable Triceps Pushdown", primaryMuscle: "triceps", equipment: "cable" },
  { slug: "barbell-back-squat", name: "Barbell Back Squat", primaryMuscle: "quads", secondaryMuscles: ["glutes"], equipment: "barbell" },
  { slug: "custom-aaaaaaaaaa", name: "Sled Push", primaryMuscle: "quads", equipment: "machine", custom: true },
  { slug: "custom-bbbbbbbbbb", name: "Old Press", primaryMuscle: "chest", equipment: "smith_machine", custom: true, archived: true },
];
const slugs = (xs: FilterableExercise[]) => xs.map((x) => x.slug);

describe("filterExercises", () => {
  it("hides archived exercises by default and keeps the list order", () => {
    expect(slugs(filterExercises(list, {}))).toEqual(list.slice(0, 5).map((e) => e.slug));
  });

  it("shows only archived ones when asked", () => {
    expect(slugs(filterExercises(list, { archived: "only" }))).toEqual(["custom-bbbbbbbbbb"]);
  });

  it("filters by muscle AND equipment together", () => {
    expect(slugs(filterExercises(list, { muscle: "chest", equipment: "barbell" }))).toEqual(["barbell-bench-press"]);
    expect(slugs(filterExercises(list, { muscle: "chest", equipment: "cable" }))).toEqual([]);
  });

  it("matches secondary muscles only when asked", () => {
    expect(slugs(filterExercises(list, { muscle: "triceps" }))).toEqual(["cable-triceps-pushdown"]);
    expect(slugs(filterExercises(list, { muscle: "triceps", includeSecondary: true }))).toEqual(["barbell-bench-press", "cable-triceps-pushdown"]);
  });

  it("searches every word across name, equipment and muscle, ignoring case and order", () => {
    expect(slugs(filterExercises(list, { query: "Barbell Bench Press" }))).toEqual(["barbell-bench-press"]);
    expect(slugs(filterExercises(list, { query: "press bench" }))).toEqual(["barbell-bench-press"]);
    expect(slugs(filterExercises(list, { query: "  barbell  " }))).toEqual(["barbell-bench-press", "barbell-back-squat"]);
    expect(slugs(filterExercises(list, { query: "quads machine" }))).toEqual(["custom-aaaaaaaaaa"]);
    expect(slugs(filterExercises(list, { query: "smith" }))).toEqual([]); // archived stays hidden
  });

  it("puts names that start with or contain the typed phrase first", () => {
    const more: FilterableExercise[] = [
      { slug: "incline-barbell-bench-press", name: "Incline Barbell Bench Press", primaryMuscle: "chest", equipment: "barbell" },
      { slug: "close-grip-bench-press", name: "Close-Grip Bench Press", primaryMuscle: "triceps", equipment: "barbell" },
      ...list,
    ];
    expect(slugs(filterExercises(more, { query: "barbell bench press" }))).toEqual(["barbell-bench-press", "incline-barbell-bench-press", "close-grip-bench-press"]);
  });

  it("drops excluded slugs", () => {
    expect(slugs(filterExercises(list, { muscle: "chest", exclude: new Set(["dumbbell-fly"]) }))).toEqual(["barbell-bench-press"]);
  });
});

describe("exerciseFacets", () => {
  it("lists only muscles and equipment that occur, in the canonical order, ignoring archived rows", () => {
    expect(exerciseFacets(list)).toEqual({ muscles: ["chest", "quads", "triceps"], equipment: ["barbell", "dumbbell", "machine", "cable"] });
  });
});
