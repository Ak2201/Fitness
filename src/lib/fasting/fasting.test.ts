import { describe, expect, it } from "vitest";
import {
  FASTING_PRESETS,
  fastingFlags,
  fastingStreak,
  fastStatus,
  formatClock,
  formatHours,
  isCompleted,
  phaseFor,
  summarizeFasts,
} from "./fasting";

const H = 3_600_000;
const start = "2026-12-20T20:00:00.000Z";
const at = (hours: number) => new Date(Date.parse(start) + hours * H);

describe("fastStatus", () => {
  it("works out elapsed, remaining and progress for a running fast", () => {
    const s = fastStatus({ startedAt: start, endedAt: null, goalHours: 16 }, at(4));
    expect(s.elapsedMs).toBe(4 * H);
    expect(s.remainingMs).toBe(12 * H);
    expect(s.progress).toBeCloseTo(0.25);
    expect(s.reachedGoal).toBe(false);
    expect(s.running).toBe(true);
    expect(s.endsAt).toBe("2026-12-21T12:00:00.000Z");
  });

  it("keeps counting past the goal: remaining is 0, overtime shows, the ring stays full", () => {
    const s = fastStatus({ startedAt: start, endedAt: null, goalHours: 16 }, at(18));
    expect(s.remainingMs).toBe(0);
    expect(s.overMs).toBe(2 * H);
    expect(s.progress).toBeCloseTo(18 / 16);
    expect(s.ringProgress).toBe(1);
    expect(s.reachedGoal).toBe(true);
  });

  it("uses the end time for a finished fast, not now", () => {
    const s = fastStatus({ startedAt: start, endedAt: at(10).toISOString(), goalHours: 16 }, at(40));
    expect(s.elapsedMs).toBe(10 * H);
    expect(s.running).toBe(false);
    expect(s.reachedGoal).toBe(false);
  });

  it("never shows negative time if the clock is slightly behind the start", () => {
    const s = fastStatus({ startedAt: start, endedAt: null, goalHours: 16 }, at(-0.01));
    expect(s.elapsedMs).toBe(0);
    expect(s.progress).toBe(0);
  });
});

describe("phaseFor", () => {
  it("labels the stages by hours", () => {
    expect(phaseFor(0).key).toBe("digesting");
    expect(phaseFor(3.99).key).toBe("digesting");
    expect(phaseFor(4).key).toBe("settling");
    expect(phaseFor(11.9).key).toBe("settling");
    expect(phaseFor(12).key).toBe("fat_burning");
    expect(phaseFor(16).key).toBe("deep");
    expect(phaseFor(40).key).toBe("deep");
    for (const h of [0, 5, 13, 20]) expect(phaseFor(h).label.length).toBeGreaterThan(3);
  });
});

describe("isCompleted", () => {
  it("is true only for an ended fast that lasted at least its goal", () => {
    expect(isCompleted({ startedAt: start, endedAt: at(16).toISOString(), goalHours: 16 })).toBe(true);
    expect(isCompleted({ startedAt: start, endedAt: at(15.99).toISOString(), goalHours: 16 })).toBe(false);
    expect(isCompleted({ startedAt: start, endedAt: null, goalHours: 16 })).toBe(false);
  });
});

describe("fastingStreak", () => {
  const done = (endIso: string, hours = 16) => ({ startedAt: new Date(Date.parse(endIso) - hours * H).toISOString(), endedAt: endIso, goalHours: hours });

  it("counts consecutive days with a completed fast, up to today", () => {
    const fasts = [done("2026-12-22T08:00:00Z"), done("2026-12-21T08:00:00Z"), done("2026-12-20T08:00:00Z"), done("2026-12-18T08:00:00Z")];
    expect(fastingStreak(fasts, "UTC", "2026-12-22")).toBe(3);
  });

  it("stays alive when today has no completed fast yet, counting from yesterday", () => {
    const fasts = [done("2026-12-21T08:00:00Z"), done("2026-12-20T08:00:00Z")];
    expect(fastingStreak(fasts, "UTC", "2026-12-22")).toBe(2);
  });

  it("is 0 when the last completed fast was before yesterday", () => {
    expect(fastingStreak([done("2026-12-19T08:00:00Z")], "UTC", "2026-12-22")).toBe(0);
    expect(fastingStreak([], "UTC", "2026-12-22")).toBe(0);
  });

  it("ignores fasts that missed their goal or are still running", () => {
    const missed = { startedAt: "2026-12-21T00:00:00Z", endedAt: "2026-12-21T10:00:00Z", goalHours: 16 };
    const running = { startedAt: "2026-12-22T00:00:00Z", endedAt: null, goalHours: 16 };
    expect(fastingStreak([done("2026-12-22T08:00:00Z"), missed, running], "UTC", "2026-12-22")).toBe(1);
  });

  it("counts two fasts on one day once", () => {
    expect(fastingStreak([done("2026-12-22T08:00:00Z", 14), done("2026-12-22T23:00:00Z", 14)], "UTC", "2026-12-22")).toBe(1);
  });

  it("uses the user's time zone to decide the day a fast ended", () => {
    // 20:00 UTC on the 21st is 01:30 on the 22nd in India, but 15:00 on the 21st in New York.
    const fasts = [done("2026-12-21T20:00:00Z"), done("2026-12-21T02:00:00Z")];
    // India: ends on the 22nd and the 21st (07:30) -> 2 days.
    expect(fastingStreak(fasts, "Asia/Kolkata", "2026-12-22")).toBe(2);
    // New York: both end on the 21st or the 20th (21:00 on the 20th) -> 21st and 20th, counted from yesterday.
    expect(fastingStreak(fasts, "America/New_York", "2026-12-22")).toBe(2);
    // UTC: both on the 21st -> 1.
    expect(fastingStreak(fasts, "UTC", "2026-12-22")).toBe(1);
  });

  it("falls back to UTC for a missing or invalid zone", () => {
    expect(fastingStreak([done("2026-12-22T08:00:00Z")], undefined, "2026-12-22")).toBe(1);
    expect(fastingStreak([done("2026-12-22T08:00:00Z")], "Not/AZone", "2026-12-22")).toBe(1);
  });
});

describe("summarizeFasts", () => {
  it("counts completed fasts and the longest one", () => {
    const fasts = [
      { startedAt: start, endedAt: at(17).toISOString(), goalHours: 16 },
      { startedAt: start, endedAt: at(10).toISOString(), goalHours: 16 },
      { startedAt: start, endedAt: null, goalHours: 16 },
    ];
    expect(summarizeFasts(fasts)).toEqual({ finished: 2, completed: 1, longestMs: 17 * H });
  });
});

describe("fastingFlags", () => {
  it("has nothing to say about an everyday goal for an adult", () => {
    expect(fastingFlags({ goalHours: 16, ageYears: 30 })).toEqual([]);
    expect(fastingFlags({ goalHours: 24, ageYears: null })).toEqual([]);
  });

  it("flags fasts over 24 h, and strongly over 72 h", () => {
    const long = fastingFlags({ goalHours: 36, ageYears: 30 });
    expect(long).toEqual([{ level: "warning", message: "Long fast: talk to a doctor first." }]);
    const veryLong = fastingFlags({ goalHours: 96, ageYears: 30 });
    expect(veryLong).toHaveLength(1);
    expect(veryLong[0].level).toBe("danger");
    expect(veryLong[0].message).toMatch(/3 days/);
  });

  it("flags under-18s, alongside any goal warning", () => {
    const flags = fastingFlags({ goalHours: 30, ageYears: 16 });
    expect(flags.map((f) => f.message)).toContain("Fasting isn't recommended under 18.");
    expect(flags).toHaveLength(2);
    expect(fastingFlags({ goalHours: 14, ageYears: 18 })).toEqual([]);
  });
});

describe("presets and formatting", () => {
  it("offers 14:10, 16:8, 18:6 and 20:4", () => {
    expect(FASTING_PRESETS.map((p) => [p.label, p.hours])).toEqual([
      ["14:10", 14],
      ["16:8", 16],
      ["18:6", 18],
      ["20:4", 20],
    ]);
  });

  it("formats a running clock and hours", () => {
    expect(formatClock(0)).toBe("00:00:00");
    expect(formatClock(16 * H + 5 * 60_000 + 9_000)).toBe("16:05:09");
    expect(formatClock(30 * H)).toBe("30:00:00");
    expect(formatHours(16 * H)).toBe("16 h");
    expect(formatHours(16.5 * H)).toBe("16 h 30 min");
    expect(formatHours(45 * 60_000)).toBe("45 min");
    expect(formatHours(0)).toBe("0 min");
  });
});
