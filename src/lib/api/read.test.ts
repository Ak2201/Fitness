import { describe, expect, it } from "vitest";
import { API_KINDS, DEFAULT_DAYS, MAX_DAYS, apiErrorFor, parseRange, shapeReadResponse } from "./read";

const today = "2026-12-22";

describe("parseRange", () => {
  it("defaults to the last 30 days, today included", () => {
    expect(parseRange({}, today)).toEqual({ ok: true, from: "2026-11-23", to: "2026-12-22" });
    expect(DEFAULT_DAYS).toBe(30);
  });

  it("takes both dates as given", () => {
    expect(parseRange({ from: "2026-01-01", to: "2026-01-31" }, today)).toEqual({ ok: true, from: "2026-01-01", to: "2026-01-31" });
    expect(parseRange({ from: "2026-05-05", to: "2026-05-05" }, today)).toEqual({ ok: true, from: "2026-05-05", to: "2026-05-05" });
  });

  it("fills a missing end: only 'to' means the 30 days up to it; only 'from' runs to today", () => {
    expect(parseRange({ to: "2026-03-30" }, today)).toEqual({ ok: true, from: "2026-03-01", to: "2026-03-30" });
    expect(parseRange({ from: "2026-12-01" }, today)).toEqual({ ok: true, from: "2026-12-01", to: "2026-12-22" });
  });

  it("allows at most 366 days, both ends included", () => {
    expect(MAX_DAYS).toBe(366);
    expect(parseRange({ from: "2024-01-01", to: "2024-12-31" }, today).ok).toBe(true); // leap year: 366 days
    const tooLong = parseRange({ from: "2025-01-01", to: "2026-01-02" }, today);
    expect(tooLong).toMatchObject({ ok: false, error: expect.stringMatching(/366/) });
    expect(parseRange({ from: "2025-01-01" }, today).ok).toBe(false);
  });

  it("rejects malformed, impossible and reversed dates", () => {
    for (const q of [
      { from: "2026-1-1", to: "2026-01-31" },
      { from: "2026-02-30", to: "2026-03-01" },
      { from: "2026-13-01", to: "2026-12-31" },
      { from: "yesterday" },
      { to: "2026-01-01T00:00:00Z" },
      { from: "2026-02-01", to: "2026-01-01" },
    ]) {
      expect(parseRange(q, today).ok, JSON.stringify(q)).toBe(false);
    }
  });

  it("treats empty parameters as missing", () => {
    expect(parseRange({ from: "", to: "" }, today)).toEqual({ ok: true, from: "2026-11-23", to: "2026-12-22" });
  });
});

describe("apiErrorFor", () => {
  it("maps database codes to HTTP statuses, never by the HTTP status PostgREST picked", () => {
    expect(apiErrorFor({ code: "28000" }).status).toBe(401);
    expect(apiErrorFor({ code: "42501" }).status).toBe(403);
    expect(apiErrorFor({ code: "53400" }).status).toBe(429);
    expect(apiErrorFor({ code: "22023" }).status).toBe(400);
    expect(apiErrorFor({ code: "XX000" }).status).toBe(500);
    expect(apiErrorFor(null).status).toBe(500);
  });
  it("gives short messages that never echo values", () => {
    for (const code of ["28000", "42501", "53400", "22023", "P0001"]) {
      const m = apiErrorFor({ code, message: "secret detail 81.5 kg" }).message;
      expect(m).not.toMatch(/secret|81\.5/);
      expect(m.length).toBeGreaterThan(5);
    }
  });
});

describe("shapeReadResponse", () => {
  const range = { from: "2026-12-01", to: "2026-12-22" };

  it("lists every kind with its database name", () => {
    expect(API_KINDS).toEqual({ workouts: "workouts", "body-weight": "body_weight", nutrition: "nutrition", activity: "activity" });
  });

  it("wraps workouts with units and keeps only the documented fields", () => {
    const data = [
      {
        id: "4f6f2b52-5d3e-4a39-9c5b-1d2a3b4c5d6e",
        name: "Push",
        date: "2026-12-02",
        startedAt: "2026-12-02T06:00:00+00:00",
        finishedAt: "2026-12-02T07:00:00+00:00",
        place: "Home gym",
        notes: "should not leak",
        sets: [
          { exercise: "bench-press", position: 0, set: 1, type: "normal", weightKg: 60, reps: 8, rpe: null, seconds: null, metres: null },
          { exercise: "rowing-machine", position: 1, set: 1, type: "normal", weightKg: null, reps: null, rpe: 7.5, seconds: 600, metres: 2000 },
        ],
      },
    ];
    const r = shapeReadResponse("workouts", range, data);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.body).toMatchObject({ kind: "workouts", from: "2026-12-01", to: "2026-12-22", count: 1 });
    expect(r.body.units).toEqual({ weight: "kg", distance: "metres", duration: "seconds", energy: "kcal" });
    const w = (r.body.data as Record<string, unknown>[])[0];
    expect(w).not.toHaveProperty("notes");
    expect((w.sets as unknown[])[1]).toMatchObject({ metres: 2000, seconds: 600 });
  });

  it("shapes body weight, nutrition and activity", () => {
    expect(shapeReadResponse("body_weight", range, [{ date: "2026-12-03", weightKg: 81.4, bodyFatPct: null }])).toMatchObject({
      ok: true,
      body: { kind: "body-weight", count: 1, data: [{ date: "2026-12-03", weightKg: 81.4, bodyFatPct: null }] },
    });
    expect(
      shapeReadResponse("nutrition", range, [{ date: "2026-12-03", kcal: 2100, proteinG: 150.5, carbsG: 210, fatG: 70.2 }]),
    ).toMatchObject({ ok: true, body: { kind: "nutrition", data: [{ kcal: 2100, proteinG: 150.5 }] } });
    expect(
      shapeReadResponse("activity", range, [
        { date: "2026-12-03", type: "walk", name: null, minutes: 40, kcal: 180, estimated: true, source: "manual" },
      ]),
    ).toMatchObject({ ok: true, body: { kind: "activity", data: [{ minutes: 40, kcal: 180, estimated: true }] } });
  });

  it("returns an empty list for no rows, and refuses rows that don't match", () => {
    expect(shapeReadResponse("nutrition", range, [])).toMatchObject({ ok: true, body: { count: 0, data: [] } });
    expect(shapeReadResponse("nutrition", range, null)).toMatchObject({ ok: true, body: { count: 0, data: [] } });
    expect(shapeReadResponse("body_weight", range, [{ date: "2026-12-03", weightKg: "heavy" }]).ok).toBe(false);
    expect(shapeReadResponse("workouts", range, { not: "a list" }).ok).toBe(false);
  });
});
