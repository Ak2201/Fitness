import { describe, expect, it } from "vitest";
import { EXERCISES_BY_SLUG } from "./library";
import { detectPlateau, groupPlateauRows, plateauAlternatives, plateauHint, sessionScore, type PlateauSession, type PlateauSet } from "./plateau";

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

  it("uses most reps for bodyweight; time, distance and assisted types need their own values", () => {
    expect(
      sessionScore("bodyweight_reps", [
        { setType: "normal", weightKg: null, reps: 8 },
        { setType: "normal", weightKg: null, reps: 11 },
      ]),
    ).toBe(11);
    expect(sessionScore("duration", [{ setType: "normal", weightKg: null, reps: null }])).toBeNull();
    expect(sessionScore("assisted_bodyweight", [{ setType: "normal", weightKg: 20, reps: 0 }])).toBeNull();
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
    expect(detectPlateau(weekly([[[null, 10]], [[null, 12]], [[null, 11]], [[null, 12]], [[null, 12]], [[null, 10]]]), "bodyweight_reps")).toMatchObject({
      stalledSessions: 4,
    });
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
    // Weight × reps rows carry no time, so a duration exercise has nothing to judge.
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
      {
        date: "2026-12-01",
        isDeload: false,
        sets: [
          { setType: "normal", weightKg: 60.5, reps: 8 },
          { setType: "normal", weightKg: 60, reps: 7 },
        ],
      },
      { date: "2026-12-08", isDeload: true, sets: [{ setType: "normal", weightKg: null, reps: 10 }] },
    ]);
    expect(g.get("b")).toHaveLength(1);
  });
});

/** Weekly sessions of time / distance / assisted sets. */
const weeklySets = (sessions: Partial<PlateauSet>[][], start = "2026-09-07"): PlateauSession[] =>
  sessions.map((s, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i * 7);
    return { date: d.toISOString().slice(0, 10), sets: s.map((x) => ({ setType: "normal" as const, weightKg: null, reps: null, ...x })) };
  });

describe("duration exercises", () => {
  const hold = (secs: number[]) => weeklySets(secs.map((t) => [{ durationSeconds: t }]));

  it("scores the longest working hold", () => {
    expect(
      sessionScore("duration", [
        { setType: "normal", weightKg: null, reps: null, durationSeconds: 45 },
        { setType: "normal", weightKg: null, reps: null, durationSeconds: 60 },
      ]),
    ).toBe(60);
    expect(sessionScore("duration", [{ setType: "warmup", weightKg: null, reps: null, durationSeconds: 90 }])).toBeNull();
  });

  it("flags a best time not beaten for 4 sessions over 3 weeks, not while it still grows", () => {
    expect(detectPlateau(hold([50, 60, 58, 55, 57, 59]), "duration")).toMatchObject({ stalledSessions: 4, weeks: 3, best: 60 });
    expect(detectPlateau(hold([50, 55, 60, 65, 70, 75]), "duration")).toBeNull();
    expect(detectPlateau(hold([60, 60, 60, 60]), "duration")).toBeNull(); // too few sessions
  });

  it("gives time-based tips, never weight or rep advice", () => {
    const h = plateauHint({ slug: "plank", trackingType: "duration", sessions: hold([50, 60, 58, 55, 57, 59]), avoid: [], exclude: [] })!;
    expect(h.tip.kind).toBe("back_off");
    expect(h.tip.text).not.toMatch(/weight|reps/i);
    const dipped = plateauHint({ slug: "plank", trackingType: "duration", sessions: hold([50, 60, 45, 45, 46, 45]), avoid: [], exclude: [] })!;
    expect(dipped.tip.kind).toBe("deload");
    expect(dipped.tip.text).toMatch(/hold/i);
  });
});

describe("distance and time exercises", () => {
  const runs = (r: [number | null, number | null][]) => weeklySets(r.map(([distanceM, durationSeconds]) => [{ distanceM, durationSeconds }]));

  it("is a plateau only when neither the best distance nor the best pace improves", () => {
    // Best 5 km in 25:00 in week 2; then shorter or slower runs.
    const flat = runs([
      [4000, 1300],
      [5000, 1500],
      [5000, 1560],
      [4500, 1400],
      [4000, 1250],
      [5000, 1530],
    ]);
    expect(detectPlateau(flat, "distance_duration")).toMatchObject({ stalledSessions: 4, weeks: 3 });
    // A faster (shorter) run is still progress.
    const faster = runs([
      [4000, 1300],
      [5000, 1500],
      [5000, 1560],
      [4500, 1400],
      [4000, 1250],
      [3000, 840],
    ]);
    expect(detectPlateau(faster, "distance_duration")).toBeNull();
    // So is a longer (slower) run.
    const longer = runs([
      [4000, 1300],
      [5000, 1500],
      [5000, 1560],
      [4500, 1400],
      [4000, 1250],
      [6000, 2100],
    ]);
    expect(detectPlateau(longer, "distance_duration")).toBeNull();
  });

  it("needs both values for pace; distance-only sets still count for distance", () => {
    expect(sessionScore("distance_duration", [{ setType: "normal", weightKg: null, reps: null, distanceM: 3000, durationSeconds: null }])).toBe(3000);
    expect(sessionScore("distance_duration", [{ setType: "normal", weightKg: null, reps: null, distanceM: null, durationSeconds: 600 }])).toBeNull();
  });

  it("gives cardio tips", () => {
    const flat = runs([
      [4000, 1300],
      [5000, 1500],
      [5000, 1560],
      [4500, 1400],
      [4000, 1250],
      [5000, 1530],
    ]);
    const h = plateauHint({ slug: "running", trackingType: "distance_duration", sessions: flat, avoid: [], exclude: [] })!;
    expect(h.tip.text).toMatch(/pace|distance|interval/i);
    expect(h.tip.text).not.toMatch(/weight|reps/i);
  });
});

describe("weight and distance exercises", () => {
  const carries = (c: [number, number][]) => weeklySets(c.map(([weightKg, distanceM]) => [{ weightKg, distanceM }]));

  it("scores the heaviest load carried any distance", () => {
    expect(
      sessionScore("weight_distance", [
        { setType: "normal", weightKg: 40, reps: null, distanceM: 30 },
        { setType: "normal", weightKg: 50, reps: null, distanceM: 20 },
      ]),
    ).toBe(50);
    expect(sessionScore("weight_distance", [{ setType: "normal", weightKg: 60, reps: null, distanceM: 0 }])).toBeNull();
  });

  it("flags a heaviest load not beaten, with load-and-distance tips", () => {
    const s = carries([
      [40, 30],
      [50, 30],
      [50, 25],
      [45, 30],
      [50, 30],
      [47.5, 30],
    ]);
    expect(detectPlateau(s, "weight_distance")).toMatchObject({ stalledSessions: 4, best: 50 });
    const h = plateauHint({ slug: "farmers-carry", trackingType: "weight_distance", sessions: s, avoid: [], exclude: [] })!;
    expect(h.tip.text).toMatch(/distance/i);
    expect(h.tip.text).not.toMatch(/reps/i);
    expect(
      detectPlateau(
        carries([
          [40, 30],
          [50, 30],
          [50, 25],
          [45, 30],
          [50, 30],
          [52.5, 30],
        ]),
        "weight_distance",
      ),
    ).toBeNull();
  });
});

describe("assisted exercises (lower assistance is better)", () => {
  const assisted = (a: [number | null, number][]) => weeklySets(a.map(([weightKg, reps]) => [{ weightKg, reps }]));

  it("scores the least assistance used for a performed set", () => {
    expect(
      sessionScore("assisted_bodyweight", [
        { setType: "normal", weightKg: 30, reps: 8 },
        { setType: "normal", weightKg: 25, reps: 5 },
      ]),
    ).toBe(25);
    expect(sessionScore("assisted_bodyweight", [{ setType: "normal", weightKg: 10, reps: 0 }])).toBeNull();
  });

  it("flags when the least assistance hasn't dropped for 4 sessions", () => {
    const s = assisted([
      [30, 8],
      [25, 8],
      [25, 8],
      [27.5, 8],
      [27.5, 8],
      [25, 8],
    ]);
    const p = detectPlateau(s, "assisted_bodyweight");
    expect(p).toMatchObject({ stalledSessions: 4, weeks: 3, best: 25 });
  });

  it("less assistance in the latest session ends it; a flat series is not 'recovering'", () => {
    expect(
      detectPlateau(
        assisted([
          [30, 8],
          [25, 8],
          [25, 8],
          [25, 8],
          [25, 8],
          [22.5, 8],
        ]),
        "assisted_bodyweight",
      ),
    ).toBeNull();
    expect(
      detectPlateau(
        assisted([
          [30, 8],
          [25, 8],
          [25, 8],
          [25, 8],
          [25, 8],
          [25, 8],
        ]),
        "assisted_bodyweight",
      ),
    ).not.toBeNull();
    // Working back down after needing more help is progress.
    expect(
      detectPlateau(
        assisted([
          [30, 8],
          [20, 8],
          [35, 8],
          [32.5, 8],
          [30, 8],
          [27.5, 8],
        ]),
        "assisted_bodyweight",
      ),
    ).toBeNull();
  });

  it("no plateau once done without help (0 kg)", () => {
    expect(
      detectPlateau(
        assisted([
          [10, 8],
          [0, 5],
          [5, 8],
          [5, 8],
          [5, 8],
          [5, 8],
        ]),
        "assisted_bodyweight",
      ),
    ).toBeNull();
    expect(
      detectPlateau(
        assisted([
          [10, 8],
          [null, 5],
          [5, 8],
          [5, 8],
          [5, 8],
          [5, 8],
        ]),
        "assisted_bodyweight",
      ),
    ).toBeNull();
  });

  it("suggests more help for an easier week when sessions needed more assistance, never 'less weight'", () => {
    const dipped = assisted([
      [30, 8],
      [20, 8],
      [25, 8],
      [25, 8],
      [25, 8],
      [25, 8],
    ]);
    const h = plateauHint({ slug: "assisted-pull-up", trackingType: "assisted_bodyweight", sessions: dipped, avoid: [], exclude: [] })!;
    expect(h.tip.kind).toBe("deload");
    expect(h.tip.text).toMatch(/assistance/i);
    expect(h.tip.text).not.toMatch(/less weight/i);
    const same = plateauHint({
      slug: "assisted-pull-up",
      trackingType: "assisted_bodyweight",
      sessions: assisted([
        [30, 8],
        [25, 8],
        [25, 8],
        [25, 8],
        [25, 8],
        [25, 8],
      ]),
      avoid: [],
      exclude: [],
    })!;
    expect(same.tip.kind).toBe("rep_range");
    expect(same.tip.text).toMatch(/assistance/i);
  });
});

describe("groupPlateauRows with time and distance", () => {
  it("keeps duration and distance as numbers", () => {
    const g = groupPlateauRows([
      {
        workoutId: "w1",
        slug: "run",
        date: "2026-12-01",
        isDeload: false,
        setType: "normal",
        weightKg: null,
        reps: null,
        durationSeconds: 1500,
        distanceM: "5000",
      },
    ]);
    expect(g.get("run")![0].sets[0]).toEqual({ setType: "normal", weightKg: null, reps: null, durationSeconds: 1500, distanceM: 5000 });
  });
});

describe("progress at the same level", () => {
  it("assisted: more reps at the same assistance is progress, then a step down in help, then more reps again", () => {
    const a = (x: [number, number][]) => weeklySets(x.map(([weightKg, reps]) => [{ weightKg, reps }]));
    const climb = a([
      [25, 6],
      [25, 7],
      [25, 8],
      [25, 9],
      [25, 10],
      [22.5, 6],
      [22.5, 7],
      [22.5, 8],
      [22.5, 9],
      [22.5, 10],
    ]);
    for (let n = 5; n <= climb.length; n++) expect(detectPlateau(climb.slice(0, n), "assisted_bodyweight")).toBeNull();
    // Reps at more assistance don't count against a lower-assistance best.
    const flat = a([
      [25, 6],
      [22.5, 8],
      [22.5, 8],
      [25, 12],
      [25, 12],
      [22.5, 8],
    ]);
    expect(detectPlateau(flat, "assisted_bodyweight")).toMatchObject({ stalledSessions: 4, best: 22.5 });
  });

  it("weight and distance: the same load carried farther is progress", () => {
    const c = (x: [number, number][]) => weeklySets(x.map(([weightKg, distanceM]) => [{ weightKg, distanceM }]));
    expect(
      detectPlateau(
        c([
          [50, 20],
          [50, 25],
          [50, 30],
          [50, 35],
          [50, 40],
          [50, 45],
        ]),
        "weight_distance",
      ),
    ).toBeNull();
    // A lighter load carried farther doesn't beat the heaviest load.
    expect(
      detectPlateau(
        c([
          [40, 30],
          [50, 30],
          [50, 30],
          [40, 60],
          [45, 50],
          [50, 30],
        ]),
        "weight_distance",
      ),
    ).toMatchObject({ stalledSessions: 4, best: 50 });
  });
});
