import { describe, expect, it } from "vitest";
import { makeMeasurementsSchema, makePhotoSchema } from "./body";

const m = makeMeasurementsSchema("2026-12-01");
const p = makePhotoSchema("2026-12-01");
const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("measurements", () => {
  it("needs at least one site; empty ones become null; rounds to 0.1 cm", () => {
    expect(m.parse({ date: "2026-12-01", waist: 88.26 })).toEqual({ date: "2026-12-01", waist: 88.3, chest: null, hips: null, arm: null, thigh: null, neck: null });
    expect(m.safeParse({ date: "2026-12-01" }).success).toBe(false);
  });
  it("rejects unlikely values and future dates", () => {
    expect(m.safeParse({ date: "2026-12-01", waist: 8 }).success).toBe(false);
    expect(m.safeParse({ date: "2026-12-01", arm: 300 }).success).toBe(false);
    expect(m.safeParse({ date: "2026-12-09", waist: 88 }).success).toBe(false);
  });
});

describe("photos", () => {
  it("accepts a file in a user folder with sane dimensions", () => {
    expect(p.safeParse({ path: `${U}/${U}.jpg`, takenOn: "2026-12-01", pose: "front", width: 1200, height: 1600 }).success).toBe(true);
  });
  it("rejects paths that escape the folder or aren't images, and odd poses", () => {
    expect(p.safeParse({ path: `../${U}.jpg`, takenOn: "2026-12-01", pose: "front", width: 1200, height: 1600 }).success).toBe(false);
    expect(p.safeParse({ path: `${U}/${U}.png`, takenOn: "2026-12-01", pose: "front", width: 1200, height: 1600 }).success).toBe(false);
    expect(p.safeParse({ path: `${U}/${U}.jpg`, takenOn: "2026-12-01", pose: "selfie", width: 1200, height: 1600 }).success).toBe(false);
  });
});
