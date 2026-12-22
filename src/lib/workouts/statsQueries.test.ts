import { describe, expect, it } from "vitest";
import { getFirstWorkoutYear, getWorkoutDates } from "./statsQueries";

/** A chainable fake of the Supabase query builder: records calls, answers `range` with pages and `maybeSingle` with one row. */
function fake(rows: { performed_on: string }[]) {
  const calls: [string, ...unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const m of ["from", "select", "not", "gte", "lte", "order", "limit"]) {
    builder[m] = (...args: unknown[]) => {
      calls.push([m, ...args]);
      return builder;
    };
  }
  builder.range = (a: number, b: number) => {
    calls.push(["range", a, b]);
    return Promise.resolve({ data: rows.slice(a, b + 1), error: null });
  };
  builder.maybeSingle = () => Promise.resolve({ data: rows[0] ?? null, error: null });
  return { client: builder as never, calls };
}

describe("getWorkoutDates", () => {
  it("reads finished workouts in the range page by page", async () => {
    const rows = Array.from({ length: 1500 }, (_, i) => ({ performed_on: i < 1000 ? "2026-03-01" : "2026-04-01" }));
    const { client, calls } = fake(rows);
    const dates = await getWorkoutDates(client, "2026-01-01", "2026-12-31");
    expect(dates).toHaveLength(1500);
    expect(calls).toContainEqual(["not", "finished_at", "is", null]);
    expect(calls).toContainEqual(["gte", "performed_on", "2026-01-01"]);
    expect(calls).toContainEqual(["lte", "performed_on", "2026-12-31"]);
    expect(calls.filter((c) => c[0] === "range")).toEqual([
      ["range", 0, 999],
      ["range", 1000, 1999],
    ]);
  });
});

describe("getFirstWorkoutYear", () => {
  it("is the year of the earliest finished workout, or null", async () => {
    expect(await getFirstWorkoutYear(fake([{ performed_on: "2024-06-02" }]).client)).toBe("2024");
    expect(await getFirstWorkoutYear(fake([]).client)).toBeNull();
  });
});
