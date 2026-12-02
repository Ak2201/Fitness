import { describe, expect, it } from "vitest";
import { mondayOf, weekRange, weeklySummary, type WeekInput } from "./weekly";

describe("mondayOf / weekRange", () => {
  it("finds the Monday of a date's week", () => {
    expect(mondayOf("2026-12-01")).toBe("2026-11-30"); // Tuesday → Monday
    expect(mondayOf("2026-11-30")).toBe("2026-11-30");
    expect(mondayOf("2026-12-06")).toBe("2026-11-30"); // Sunday
  });
  it("a week in progress ends today; a past week runs Monday–Sunday", () => {
    expect(weekRange("2026-11-30", "2026-12-02")).toEqual({ start: "2026-11-30", end: "2026-12-02", complete: false, days: 3 });
    expect(weekRange("2026-11-23", "2026-12-02")).toEqual({ start: "2026-11-23", end: "2026-11-29", complete: true, days: 7 });
  });
});

const days = (start: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });

const base = (over: Partial<WeekInput> = {}): WeekInput => ({
  weekStart: "2026-11-23",
  today: "2026-12-02",
  goal: "lose",
  food: Object.fromEntries(days("2026-11-23", 7).map((d) => [d, { kcal: 2100, protein: 140 }])),
  targetFor: () => ({ calories: 2100, proteinG: 150 }),
  weighIns: [
    ...days("2026-11-16", 7).map((date) => ({ date, weightKg: 81 })),
    ...days("2026-11-23", 7).map((date) => ({ date, weightKg: 80.5 })),
  ],
  gymDays: [1, 3, 5],
  workoutsDone: [
    { date: "2026-11-23", name: "Upper A" },
    { date: "2026-11-25", name: "Lower A" },
    { date: "2026-11-27", name: "Upper B" },
  ],
  activeKcal: { "2026-11-23": 500, "2026-11-24": 300 },
  waist: { latest: { date: "2026-11-29", cm: 87 }, previous: { date: "2026-11-01", cm: 88.5 } },
  ...over,
});

describe("weeklySummary", () => {
  it("adds up a full week: food, protein, weight, training, activity, waist", () => {
    const s = weeklySummary(base());
    expect(s.range).toEqual({ start: "2026-11-23", end: "2026-11-29", complete: true, days: 7 });
    expect(s.food).toEqual({ daysLogged: 7, daysCounted: 7, avgKcal: 2100, avgTarget: 2100, diffKcal: 0, avgProtein: 140, proteinTarget: 150, proteinDays: 7 });
    expect(s.weight).toEqual({ avgKg: 80.5, previousAvgKg: 81, changeKg: -0.5, weighIns: 7 });
    expect(s.training).toEqual({ done: 3, planned: 3, names: ["Upper A", "Lower A", "Upper B"] });
    expect(s.activity).toEqual({ avgActiveKcal: 400, days: 2 });
    expect(s.waist).toEqual({ cm: 87, changeCm: -1.5 });
  });

  it("wins and watch-outs are decided here, in plain words", () => {
    const s = weeklySummary(base());
    expect(s.wins).toEqual([
      "Logged food 7 of 7 days.",
      "Calories on target (2,100 kcal a day on average).",
      "Protein close to target every day.",
      "All 3 planned sessions done.",
      "Weekly average weight down 0.5 kg.",
      "Waist down 1.5 cm.",
    ]);
    expect(s.watch).toEqual([]);
  });

  it("flags gaps without judging", () => {
    const food = Object.fromEntries(days("2026-11-23", 3).map((d) => [d, { kcal: 2600, protein: 90 }]));
    const s = weeklySummary(base({ food, workoutsDone: [{ date: "2026-11-23", name: "Upper A" }], waist: null }));
    expect(s.watch).toEqual([
      "Food logged on 3 of 7 days, so the calorie numbers are rough.",
      "Averaged 500 kcal a day over target on logged days.",
      "Protein averaged 90 g against 150 g.",
      "1 of 3 planned sessions done. Missed ones move to your next gym day.",
    ]);
  });

  it("a week in progress only counts days so far, and planned sessions so far", () => {
    const s = weeklySummary(base({ weekStart: "2026-11-30", today: "2026-12-02", food: {}, weighIns: [], workoutsDone: [], activeKcal: {} }));
    expect(s.range).toMatchObject({ complete: false, days: 3 });
    expect(s.training.planned).toBe(2); // Mon and Wed so far
    expect(s.food.avgKcal).toBeNull();
    expect(s.weight.avgKg).toBeNull();
  });

  it("in a week in progress, today's unfinished food doesn't drag the averages down", () => {
    const food = { "2026-11-30": { kcal: 2100, protein: 150 }, "2026-12-01": { kcal: 2050, protein: 140 }, "2026-12-02": { kcal: 300, protein: 10 } };
    const s = weeklySummary(base({ weekStart: "2026-11-30", today: "2026-12-02", food }));
    expect(s.food).toMatchObject({ daysLogged: 2, daysCounted: 2, avgKcal: 2075 });
    expect(s.watch.join(" ")).not.toMatch(/under target/);
    const monday = weeklySummary(base({ weekStart: "2026-11-30", today: "2026-11-30", food: { "2026-11-30": { kcal: 800, protein: 50 } } }));
    expect(monday.food).toMatchObject({ daysLogged: 1, daysCounted: 1, avgKcal: 800 });
  });

  it("weight going the wrong way for the goal is a watch-out only beyond normal water swings", () => {
    const up = (kg: number) => [...days("2026-11-16", 7).map((date) => ({ date, weightKg: 80 })), ...days("2026-11-23", 7).map((date) => ({ date, weightKg: kg }))];
    expect(weeklySummary(base({ weighIns: up(80.2) })).watch).not.toContainEqual(expect.stringMatching(/weight/i));
    expect(weeklySummary(base({ weighIns: up(80.6) })).watch).toContain("Weekly average weight up 0.6 kg. One week can be water; watch the trend.");
    expect(weeklySummary(base({ goal: "gain", weighIns: up(80.6) })).wins).toContain("Weekly average weight up 0.6 kg.");
    expect(weeklySummary(base({ goal: "gain", weighIns: up(80.6), weightUnit: "lb" })).wins).toContain("Weekly average weight up 1.3 lb.");
  });
});
