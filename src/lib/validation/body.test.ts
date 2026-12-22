import { describe, expect, it } from "vitest";
import { makeMeasurementsSchema, makePhotoSchema } from "./body";

const m = makeMeasurementsSchema("2026-12-01");
const p = makePhotoSchema("2026-12-01");
const U = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("measurements", () => {
  it("needs at least one site; empty ones become null; rounds to 0.1 cm", () => {
    expect(m.parse({ date: "2026-12-01", waist: 88.26 })).toEqual({
      date: "2026-12-01",
      waist: 88.3,
      chest: null,
      hips: null,
      arm: null,
      thigh: null,
      neck: null,
      shoulders: null,
      forearm: null,
      calf: null,
    });
    expect(m.safeParse({ date: "2026-12-01" }).success).toBe(false);
  });
  it("rejects unlikely values and future dates", () => {
    expect(m.safeParse({ date: "2026-12-01", waist: 8 }).success).toBe(false);
    expect(m.safeParse({ date: "2026-12-01", arm: 300 }).success).toBe(false);
    expect(m.safeParse({ date: "2026-12-09", waist: 88 }).success).toBe(false);
  });
  it("takes shoulders, forearm and calf within the database limits", () => {
    expect(m.parse({ date: "2026-12-01", shoulders: 118, forearm: 29.5, calf: 38 })).toMatchObject({ shoulders: 118, forearm: 29.5, calf: 38 });
    expect(m.safeParse({ date: "2026-12-01", shoulders: 40 }).success).toBe(false);
    expect(m.safeParse({ date: "2026-12-01", forearm: 75 }).success).toBe(false);
    expect(m.safeParse({ date: "2026-12-01", calf: 10 }).success).toBe(false);
  });
  it("converts inches to cm on the server and checks the range in cm", () => {
    expect(m.parse({ date: "2026-12-01", unit: "in", waist: 34.5, calf: 15 })).toMatchObject({ waist: 87.6, calf: 38.1 });
    expect(m.safeParse({ date: "2026-12-01", unit: "in", waist: 120 }).success).toBe(false); // 304.8 cm
    expect(m.safeParse({ date: "2026-12-01", unit: "ft", waist: 3 }).success).toBe(false);
  });
  it("words range errors in the unit the user typed in", () => {
    const r = m.safeParse({ date: "2026-12-01", unit: "in", waist: 5 });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ path: ["waist"], message: "11.9–98.4 in" });
    const c = m.safeParse({ date: "2026-12-01", waist: 5 });
    expect(c.error?.issues[0]).toMatchObject({ path: ["waist"], message: "30–250 cm" });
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
