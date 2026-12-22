import { describe, expect, it } from "vitest";
import { dismiss, isDismissed, parseDismissStore, PLATEAU_DISMISS_MS } from "./plateauDismiss";

const now = Date.UTC(2026, 11, 22);

describe("plateau dismiss store", () => {
  it("hides a hint for two weeks, then shows it again", () => {
    const s = dismiss({}, "barbell-back-squat", now);
    expect(s).toEqual({ "barbell-back-squat": now + PLATEAU_DISMISS_MS });
    expect(isDismissed(s, "barbell-back-squat", now + PLATEAU_DISMISS_MS - 1)).toBe(true);
    expect(isDismissed(s, "barbell-back-squat", now + PLATEAU_DISMISS_MS)).toBe(false);
    expect(isDismissed(s, "leg-press", now)).toBe(false);
  });

  it("reads damaged or old data safely and drops expired entries", () => {
    expect(parseDismissStore(null, now)).toEqual({});
    expect(parseDismissStore("not json", now)).toEqual({});
    expect(parseDismissStore("[1,2]", now)).toEqual({});
    expect(parseDismissStore(JSON.stringify({ a: now + 5, b: now - 5, "Bad Slug": now + 5, c: "x" }), now)).toEqual({ a: now + 5 });
  });

  it("stores only slugs and expiry times", () => {
    const s = dismiss(parseDismissStore(null, now), "leg-press", now);
    expect(Object.values(s).every((v) => typeof v === "number")).toBe(true);
  });
});
