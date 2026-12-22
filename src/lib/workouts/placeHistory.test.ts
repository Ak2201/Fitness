import { describe, expect, it } from "vitest";
import { distinctPlaces, historyDayLabel, PLACE_PAGE_SIZE, placeHistoryRequestSchema, takePage } from "./placeHistory";

describe("distinctPlaces", () => {
  it("keeps each exact place once, newest first, trimmed, skipping blanks", () => {
    const rows = [
      { place: "Home gym" },
      { place: " Park " },
      { place: null },
      { place: "Home gym" },
      { place: "home gym" },
      { place: "   " },
      { place: "Park" },
    ];
    // Different spellings stay separate: the history query matches the place exactly.
    expect(distinctPlaces(rows)).toEqual(["Home gym", "Park", "home gym"]);
  });

  it("stops at the limit", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ place: `Gym ${i}` }));
    expect(distinctPlaces(rows, 3)).toEqual(["Gym 0", "Gym 1", "Gym 2"]);
  });
});

describe("takePage", () => {
  it("returns a page and says whether there is more", () => {
    const rows = Array.from({ length: PLACE_PAGE_SIZE + 1 }, (_, i) => i);
    expect(takePage(rows)).toEqual({ items: rows.slice(0, PLACE_PAGE_SIZE), hasMore: true });
    expect(takePage(rows.slice(0, PLACE_PAGE_SIZE))).toEqual({ items: rows.slice(0, PLACE_PAGE_SIZE), hasMore: false });
    expect(takePage([])).toEqual({ items: [], hasMore: false });
  });
});

describe("placeHistoryRequestSchema", () => {
  it("trims the place and checks the offset", () => {
    expect(placeHistoryRequestSchema.parse({ place: "  Home   gym ", offset: 30 })).toEqual({ place: "Home gym", offset: 30 });
    expect(placeHistoryRequestSchema.parse({ place: "Park" })).toEqual({ place: "Park", offset: 0 });
  });

  it("rejects a blank or long place and a bad offset", () => {
    expect(placeHistoryRequestSchema.safeParse({ place: "   ", offset: 0 }).success).toBe(false);
    expect(placeHistoryRequestSchema.safeParse({ place: null, offset: 0 }).success).toBe(false);
    expect(placeHistoryRequestSchema.safeParse({ place: "x".repeat(61), offset: 0 }).success).toBe(false);
    expect(placeHistoryRequestSchema.safeParse({ place: "Park", offset: -1 }).success).toBe(false);
    expect(placeHistoryRequestSchema.safeParse({ place: "Park", offset: 1.5 }).success).toBe(false);
    expect(placeHistoryRequestSchema.safeParse({ place: "Park", offset: 100_000 }).success).toBe(false);
  });
});

describe("historyDayLabel", () => {
  it("adds the year so dates across all history are clear", () => {
    expect(historyDayLabel("2026-12-21")).toBe("Mon, 21 Dec 2026");
    expect(historyDayLabel("bad")).toBe("bad");
  });
});
