import { describe, expect, it } from "vitest";
import { localParts, planEditedTimes, zonedToUtc } from "./editTimes";

const NOW = new Date("2027-01-26T18:00:00Z");

describe("zonedToUtc", () => {
  it("turns a local date and time into the right instant", () => {
    expect(zonedToUtc("2027-01-26", "09:30", "Europe/London").toISOString()).toBe("2027-01-26T09:30:00.000Z");
    expect(zonedToUtc("2027-07-01", "09:30", "Europe/London").toISOString()).toBe("2027-07-01T08:30:00.000Z"); // summer time
    expect(zonedToUtc("2027-01-26", "09:30", "Asia/Kolkata").toISOString()).toBe("2027-01-26T04:00:00.000Z");
    expect(zonedToUtc("2027-01-26", "23:15", "America/Los_Angeles").toISOString()).toBe("2027-01-27T07:15:00.000Z");
  });

  it("uses UTC for a missing or invalid zone", () => {
    expect(zonedToUtc("2027-01-26", "09:30", undefined).toISOString()).toBe("2027-01-26T09:30:00.000Z");
    expect(zonedToUtc("2027-01-26", "09:30", "Not/AZone").toISOString()).toBe("2027-01-26T09:30:00.000Z");
  });

  it("round-trips with localParts", () => {
    const at = new Date("2027-03-14T15:07:00Z");
    for (const tz of ["Asia/Kolkata", "America/New_York", "Australia/Adelaide", "UTC"]) {
      const p = localParts(at, tz);
      expect(zonedToUtc(p.date, p.time, tz).toISOString()).toBe(at.toISOString());
    }
  });
});

describe("planEditedTimes", () => {
  const current = { startedAt: "2027-01-20T09:00:00Z", durationSeconds: 3600 };
  const base = { date: "2027-01-20", startTime: "09:00", durationMinutes: 60, timeZone: "UTC", today: "2027-01-26", now: NOW, current };

  it("reports no change when the form still shows the stored times (keeps seconds as logged)", () => {
    expect(planEditedTimes({ ...base, current: { startedAt: "2027-01-20T09:00:41Z", durationSeconds: 3620 } })).toEqual({ ok: true, unchanged: true });
  });

  it("compares the date with the stored workout date when there is one", () => {
    const current = { startedAt: "2027-01-20T23:30:00Z", durationSeconds: 3600, performedOn: "2027-01-20" };
    // 23:30 UTC is already 21 Jan in India, but the form shows the stored date, 20 Jan.
    expect(planEditedTimes({ ...base, timeZone: "Asia/Kolkata", startTime: "05:00", current })).toEqual({ ok: true, unchanged: true });
  });

  it("recomputes start, finish, date and duration from the form", () => {
    const r = planEditedTimes({ ...base, date: "2027-01-21", startTime: "18:30", durationMinutes: 75, timeZone: "Asia/Kolkata" });
    expect(r).toEqual({
      ok: true,
      unchanged: false,
      values: {
        performed_on: "2027-01-21",
        started_at: "2027-01-21T13:00:00.000Z",
        finished_at: "2027-01-21T14:15:00.000Z",
        duration_seconds: 4500,
      },
    });
  });

  it("refuses a date after the user's today", () => {
    const r = planEditedTimes({ ...base, date: "2027-01-27" });
    expect(r).toMatchObject({ ok: false, fieldErrors: { date: expect.stringMatching(/future/) } });
  });

  it("refuses a start or finish that is still to come", () => {
    expect(planEditedTimes({ ...base, date: "2027-01-26", startTime: "19:00" })).toMatchObject({ ok: false, fieldErrors: { startTime: expect.stringMatching(/future/) } });
    expect(planEditedTimes({ ...base, date: "2027-01-26", startTime: "17:00", durationMinutes: 90 })).toMatchObject({
      ok: false,
      fieldErrors: { durationMinutes: expect.stringMatching(/future/) },
    });
  });

  it("refuses durations over 24 hours or under a minute", () => {
    expect(planEditedTimes({ ...base, durationMinutes: 1441 })).toMatchObject({ ok: false, fieldErrors: { durationMinutes: expect.any(String) } });
    expect(planEditedTimes({ ...base, durationMinutes: 0 })).toMatchObject({ ok: false, fieldErrors: { durationMinutes: expect.any(String) } });
  });

  it("works when nothing was stored for the duration", () => {
    const r = planEditedTimes({ ...base, current: { startedAt: "2027-01-20T09:00:00Z", durationSeconds: null } });
    expect(r).toMatchObject({ ok: true, unchanged: false, values: { duration_seconds: 3600 } });
  });
});
