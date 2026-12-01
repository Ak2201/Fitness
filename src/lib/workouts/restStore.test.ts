// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { clearRest, loadRest, parseRest, saveRest } from "./restStore";

const W = "11111111-1111-4111-8111-111111111111";

describe("parseRest", () => {
  it("accepts a stored rest for the same workout", () => {
    expect(parseRest(JSON.stringify({ workoutId: W, endsAt: 1000, totalSeconds: 90, next: "Next: set 2" }), W)).toEqual({
      endsAt: 1000,
      totalSeconds: 90,
      next: "Next: set 2",
    });
  });

  it("ignores another workout's rest, junk and bad numbers", () => {
    expect(parseRest(JSON.stringify({ workoutId: "other", endsAt: 1000, totalSeconds: 90 }), W)).toBeNull();
    expect(parseRest("not json", W)).toBeNull();
    expect(parseRest(null, W)).toBeNull();
    expect(parseRest(JSON.stringify({ workoutId: W, endsAt: "x", totalSeconds: 90 }), W)).toBeNull();
    expect(parseRest(JSON.stringify({ workoutId: W, endsAt: 1000, totalSeconds: 0 }), W)).toBeNull();
  });

  it("with no workout id given, returns the stored workout's rest", () => {
    expect(parseRest(JSON.stringify({ workoutId: W, endsAt: 5, totalSeconds: 60 }))).toEqual({ endsAt: 5, totalSeconds: 60, workoutId: W });
  });
});

describe("saveRest / loadRest / clearRest", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips through localStorage", () => {
    saveRest(W, { endsAt: 2000, totalSeconds: 120 });
    expect(loadRest(W)).toEqual({ endsAt: 2000, totalSeconds: 120 });
    clearRest();
    expect(loadRest(W)).toBeNull();
  });

  it("saving null clears it", () => {
    saveRest(W, { endsAt: 2000, totalSeconds: 120 });
    saveRest(W, null);
    expect(loadRest(W)).toBeNull();
  });
});
