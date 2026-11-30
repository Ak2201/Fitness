import { describe, expect, it } from "vitest";
import { linearTrend, rollingAverage } from "./weight";

describe("rollingAverage", () => {
  it("averages the 7 days ending on each date, handling gaps", () => {
    const r = rollingAverage([
      { date: "2026-11-03", weightKg: 81 },
      { date: "2026-11-01", weightKg: 80 },
      { date: "2026-11-07", weightKg: 79 },
      { date: "2026-11-10", weightKg: 78 },
    ]);
    expect(r).toEqual([
      { date: "2026-11-01", avgKg: 80 },
      { date: "2026-11-03", avgKg: 80.5 },
      { date: "2026-11-07", avgKg: 80 }, // 1st, 3rd, 7th
      { date: "2026-11-10", avgKg: 78.5 }, // 7th and 10th (1st and 3rd are older than 7 days)
    ]);
  });
  it("a single weigh-in is its own average", () => {
    expect(rollingAverage([{ date: "2026-11-01", weightKg: 80 }])).toEqual([{ date: "2026-11-01", avgKg: 80 }]);
  });
});

describe("linearTrend", () => {
  const losing = Array.from({ length: 15 }, (_, i) => ({
    date: `2026-11-${String(i * 2 + 1).padStart(2, "0")}`,
    weightKg: 80 - (i * 2 * 0.5) / 7, // −0.5 kg/week
  }));

  it("finds the weekly rate of change", () => {
    const t = linearTrend(losing, "2026-11-29")!;
    expect(t.kgPerWeek).toBeCloseTo(-0.5, 2);
    expect(t.start.date).toBe("2026-11-03"); // first weigh-in inside the 28-day window
    expect(t.end.date).toBe("2026-11-29");
    expect(t.end.weightKg).toBeLessThan(t.start.weightKg);
  });

  it("is flat when weight doesn't change", () => {
    const flat = [1, 4, 8, 12].map((d) => ({ date: `2026-11-${String(d).padStart(2, "0")}`, weightKg: 75 }));
    expect(linearTrend(flat, "2026-11-12")?.kgPerWeek).toBe(0);
  });

  it("needs at least 3 weigh-ins spanning a week", () => {
    expect(linearTrend(losing.slice(0, 2), "2026-11-03")).toBeNull();
    const tight = [1, 2, 3, 4].map((d) => ({ date: `2026-11-0${d}`, weightKg: 80 - d * 0.1 }));
    expect(linearTrend(tight, "2026-11-04")).toBeNull();
  });

  it("only uses the last 28 days", () => {
    const old = [{ date: "2026-09-01", weightKg: 95 }, ...losing];
    expect(linearTrend(old, "2026-11-29")?.kgPerWeek).toBeCloseTo(-0.5, 2);
  });
});
