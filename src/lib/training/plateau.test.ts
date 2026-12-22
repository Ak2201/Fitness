import { describe, expect, it } from "vitest";
import { EXERCISES_BY_SLUG } from "./library";
import { detectPlateau, groupPlateauRows, plateauAlternatives, plateauHint, sessionScore, type PlateauSession } from "./plateau";

/** Weekly sessions from 2026-09-07, each one working set unless given more. */
const weekly = (sets: [number | null, number][][], start = "2026-09-07", everyDays = 7): PlateauSession[] =>
  sets.map((s, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i * everyDays);
    return { date: d.toISOString().slice(0, 10), sets: s.map(([weightKg, reps]) => ({ setType: "normal" as const, weightKg, reps })) };
  });

describe("sessionScore", () => {
  it("uses the best e1RM of working sets for weight × reps, ignoring warm-ups and 13+ rep sets", () => {
    const sets = [
      { setType: "warmup" as const, weightKg: 200, reps: 5 },
      { setType: "normal" as const, weightKg: 100, reps: 5 },
      { setType: "normal" as const, weightKg: 60, reps: 20 },
    ];
    expect(sessionScore("weight_reps", sets)).toBeCloseTo(116.7, 1);
    expect(sessionScore("weight_reps", [{ setType: "normal", weightKg: 40, reps: 20 }])).toBeNull();
  });

  it("uses most reps for bodyweight, and nothing for time, distance or assisted types", () => {
    expect(sessionScore("bodyweight_reps", [{ setType: "normal", weightKg: null, reps: 8 }, { setType: "normal", weightKg: null, reps: 11 }])).toBe(11);
    expect(sessionScore("duration", [{ setType: "normal", weightKg: null, reps: null }])).toBeNull();
    expect(sessionScore("assisted_bodyweight", [{ setType: "normal", weightKg: 20, reps: 8 }])).toBeNull();
  });
});

describe("detectPlateau", () => {
  it("flags 4 sessions over 3 weeks without beating the best", () => {
    const s = weekly([[[100, 5]], [[102.5, 5]], [[102.5, 5]], [[100, 5]], [[102.5, 4]], [[102.5, 5]]]);
    const p = detectPlateau(s, "weight_reps");
    expect(p).toMatchObject({ stalledSessions: 4, weeks: 3 });
  });

  it("is not a plateau while still improving, with too few sessions, or within 3 weeks", () => {
    expect(detectPlateau(weekly([[[100, 5]], [[102.5, 5]], [[105, 5]], [[107.5, 5]], [[110, 5]]]), "weight_reps")).toBeNull();
    expect(detectPlateau(weekly([[[100, 5]], [[100, 5]], [[100, 5]], [[100, 5]]]), "weight_reps")).toBeNull(); // 3 stalled
    // Four stalled sessions, but every 3 days: only 9 days.
    expect(detectPlateau(weekly([[[100, 5]], [[100, 5]], [[100, 5]], [[100, 5]], [[100, 5]]], "2026-09-07", 3), "weight_reps")).toBeNull();
  });

  it("a new best in the latest session ends the plateau", () => {
    expect(detectPlateau(weekly([[[100, 5]], [[100, 5]], [[100, 5]], [[100, 5]], [[100, 5]], [[100, 6]]]), "weight_reps")).toBeNull();
  });

  it("leaves deload sessions out and sorts by date", () => {
    const s = weekly([[[100, 5]], [[100, 5]], [[100, 5]], [[100, 5]], [[100, 5]]]);
    const withDeload = [...s, { date: "2026-10-12", isDeload: true, sets: [{ setType: "normal" as const, weightKg: 200, reps: 5 }] }].reverse();
    expect(detectPlateau(withDeload, "weight_reps")).toMatchObject({ stalledSessions: 4 });
  });

  it("counts reps for bodyweight exercises", () => {
    expect(detectPlateau(weekly([[[null, 10]], [[null, 12]], [[null, 11]], [[null, 12]], [[null, 12]], [[null, 10]]]), "bodyweight_reps")).toMatchObject({ stalledSessions: 4 });
    expect(detectPlateau(weekly([[[null, 10]], [[null, 12]], [[null, 11]], [[null, 12]], [[null, 12]], [[null, 13]]]), "bodyweight_reps")).toBeNull();
  });
});

describe("plateauAlternatives", () => {
  it("offers up to 3 exercises with the same main muscle and pattern, skipping avoided and excluded ones", () => {
    const squat = EXERCISES_BY_SLUG.get("barbell-back-squat")!;
    const all = plateauAlternatives("barbell-back-squat", [], []);
    expect(all.length).toBeGreaterThanOrEqual(2);
    expect(all.length).toBeLessThanOrEqual(3);
    for (const a of all) {
      const e = EXERCISES_BY_SLUG.get(a.slug)!;
      expect(e.pattern).toBe(squat.pattern);
      expect(e.primaryMuscle).toBe(squat.primaryMuscle);
      expect(a.slug).not.toBe("barbell-back-squat");
    }
    const without = plateauAlternatives("barbell-back-squat", [all[0].slug], [all[1].slug]);
    expect(without.map((a) => a.slug)).not.toContain(all[0].slug);
    expect(without.map((a) => a.slug)).not.toContain(all[1].slug);
    expect(plateauAlternatives("custom-123", [], [])).toEqual([]);
  });
});

describe("plateauHint", () => {
  const stalled = weekly([[[100, 5]], [[102.5, 5]], [[102.5, 5]], [[102.5, 5]], [[102.5, 5]], [[102.5, 5]]]);

  it("puts the plateau, a tip and alternatives together", () => {
    const h = plateauHint({ slug: "barbell-back-squat", trackingType: "weight_reps", sessions: stalled, avoid: [], exclude: [] });
    expect(h).not.toBeNull();
    expect(h!.tip.kind).toBe("rep_range"); // same reps every time
    expect(h!.tip.text.length).toBeGreaterThan(10);
    expect(h!.alternatives.length).toBeGreaterThanOrEqual(2);
    expect(plateauHint({ slug: "barbell-back-squat", trackingType: "duration", sessions: stalled, avoid: [], exclude: [] })).toBeNull();
  });

  it("suggests a lighter week when recent sessions fell clearly below the best", () => {
    const dipped = weekly([[[100, 5]], [[110, 5]], [[95, 5]], [[95, 5]], [[95, 4]], [[95, 5]]]);
    expect(plateauHint({ slug: "barbell-back-squat", trackingType: "weight_reps", sessions: dipped, avoid: [], exclude: [] })!.tip.kind).toBe("deload");
  });

  it("suggests a back-off set when reps already vary", () => {
    const varied = weekly([[[100, 5]], [[110, 6]], [[115, 3]], [[105, 6]], [[100, 8]], [[112.5, 4]]]);
    expect(plateauHint({ slug: "barbell-back-squat", trackingType: "weight_reps", sessions: varied, avoid: [], exclude: [] })!.tip.kind).toBe("back_off");
  });
});

describe("recovering after a dip", () => {
  it("climbing back towards an old best is progress, not a plateau", () => {
    const s = weekly([[[100, 5]], [[120, 5]], [[96, 5]], [[102, 5]], [[108, 5]], [[114, 5]]]);
    expect(detectPlateau(s, "weight_reps")).toBeNull();
  });
});

describe("groupPlateauRows", () => {
  it("groups rows into one session per workout and exercise, with numeric weights", () => {
    const rows = [
      { workoutId: "w1", slug: "a", date: "2026-12-01", isDeload: false, setType: "normal", weightKg: "60.5", reps: 8 },
      { workoutId: "w1", slug: "a", date: "2026-12-01", isDeload: false, setType: "odd", weightKg: 60, reps: 7 },
      { workoutId: "w2", slug: "a", date: "2026-12-08", isDeload: true, setType: "normal", weightKg: null, reps: 10 },
      { workoutId: "w1", slug: "b", date: "2026-12-01", isDeload: false, setType: "drop", weightKg: 20, reps: 12 },
    ];
    const g = groupPlateauRows(rows);
    expect(g.get("a")).toEqual([
      { date: "2026-12-01", isDeload: false, sets: [{ setType: "normal", weightKg: 60.5, reps: 8 }, { setType: "normal", weightKg: 60, reps: 7 }] },
      { date: "2026-12-08", isDeload: true, sets: [{ setType: "normal", weightKg: null, reps: 10 }] },
    ]);
    expect(g.get("b")).toHaveLength(1);
  });
});
