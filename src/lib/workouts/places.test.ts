import { describe, expect, it } from "vitest";
import { filterByPlace, MAX_PLACE_LENGTH, normalizePlace, placeInputSchema, recentPlaces, samePlace } from "./places";

describe("normalizePlace", () => {
  it("trims and folds runs of spaces", () => {
    expect(normalizePlace("  Home   gym \n")).toBe("Home gym");
  });
  it("turns empty or blank text into null", () => {
    expect(normalizePlace("")).toBeNull();
    expect(normalizePlace("   ")).toBeNull();
    expect(normalizePlace(null)).toBeNull();
    expect(normalizePlace(undefined)).toBeNull();
  });
});

describe("placeInputSchema", () => {
  it("accepts 1–60 characters after trimming", () => {
    expect(placeInputSchema.parse(" Iron Works ")).toBe("Iron Works");
    expect(placeInputSchema.parse("x".repeat(MAX_PLACE_LENGTH))).toHaveLength(60);
  });
  it("maps an empty or blank value to null (clears the place)", () => {
    expect(placeInputSchema.parse("")).toBeNull();
    expect(placeInputSchema.parse("   ")).toBeNull();
    expect(placeInputSchema.parse(null)).toBeNull();
  });
  it("rejects over 60 characters and non-strings", () => {
    expect(placeInputSchema.safeParse("x".repeat(61)).success).toBe(false);
    expect(placeInputSchema.safeParse(42).success).toBe(false);
  });
  it("leaves undefined alone so callers can mean 'unchanged'", () => {
    expect(placeInputSchema.optional().parse(undefined)).toBeUndefined();
  });
});

describe("samePlace", () => {
  it("ignores case and extra spaces", () => {
    expect(samePlace("Home Gym", " home  gym")).toBe(true);
    expect(samePlace("Home Gym", "Work gym")).toBe(false);
    expect(samePlace(null, "Home")).toBe(false);
  });
});

describe("recentPlaces", () => {
  it("returns distinct places newest first, at most 8", () => {
    const rows = ["A", "B", "A", "C", "D", "E", "F", "G", "H", "I"].map((place) => ({ place }));
    expect(recentPlaces(rows)).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
  });
  it("treats different case and spacing as the same place and keeps the newest spelling", () => {
    expect(recentPlaces([{ place: "home gym" }, { place: "Home  Gym" }, { place: "Park" }])).toEqual(["home gym", "Park"]);
  });
  it("skips empty and missing places", () => {
    expect(recentPlaces([{ place: null }, { place: "  " }, { place: "Park" }, {}])).toEqual(["Park"]);
  });
  it("can take a smaller limit", () => {
    expect(recentPlaces([{ place: "A" }, { place: "B" }], 1)).toEqual(["A"]);
  });
});

describe("filterByPlace", () => {
  const items = [
    { id: "1", place: "Home gym" },
    { id: "2", place: null },
    { id: "3", place: "home gym " },
    { id: "4", place: "Park" },
  ];
  it("keeps only workouts at that place (case-insensitive)", () => {
    expect(filterByPlace(items, "HOME GYM").map((i) => i.id)).toEqual(["1", "3"]);
  });
  it("returns everything with no place chosen", () => {
    expect(filterByPlace(items, null)).toHaveLength(4);
  });
});
