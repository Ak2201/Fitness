import { describe, expect, it } from "vitest";
import { canDo, defaultsForPlace, EQUIPMENT_ITEMS, type EquipmentItem } from "./equipment";
import { EXERCISES_BY_SLUG, LEVELS, type Level } from "./library";
import { buildQuickWorkout, FINISHER_SLUGS, muscleSlots, QUICK_MUSCLE_PATTERNS, quickPreview, quickTitle, withFinisherTarget, type QuickContext } from "./quick";
import { FINISHER_TYPES, QUICK_FOCUSES, QUICK_MINUTES, QUICK_MUSCLES, quickChoicesSchema, type QuickChoices } from "./quickChoices";
import { estimateSessionMinutes } from "./sessionSize";

const ctx = (over: Partial<QuickContext> = {}): QuickContext => ({ level: "intermediate", items: [...EQUIPMENT_ITEMS], avoid: [], notReady: [], ...over });
const choices = (over: Partial<QuickChoices> = {}): QuickChoices => quickChoicesSchema.parse({ focus: "upper", minutes: 45, place: "mine", ...over });
const slugs = (w: ReturnType<typeof buildQuickWorkout>) => w.exercises.map((e) => e.slug);

describe("quickChoicesSchema", () => {
  it("accepts the sheet's choices and fills defaults", () => {
    expect(choices()).toEqual({ focus: "upper", muscles: [], minutes: 45, place: "mine", variant: 0, swaps: [], finisher: null });
  });

  it("rejects other minutes, unknown focus, muscle mode without muscles, out-of-range finisher and swaps", () => {
    const base = { focus: "upper", minutes: 45, place: "mine" };
    expect(quickChoicesSchema.safeParse({ ...base, minutes: 40 }).success).toBe(false);
    expect(quickChoicesSchema.safeParse({ ...base, focus: "legs_day" }).success).toBe(false);
    expect(quickChoicesSchema.safeParse({ ...base, focus: "muscles" }).success).toBe(false);
    expect(quickChoicesSchema.safeParse({ ...base, muscles: ["chest", "chest"] }).success).toBe(false);
    expect(quickChoicesSchema.safeParse({ ...base, finisher: { type: "running", minutes: 30 } }).success).toBe(false);
    expect(quickChoicesSchema.safeParse({ ...base, finisher: { type: "badminton", minutes: 10 } }).success).toBe(false);
    expect(quickChoicesSchema.safeParse({ ...base, swaps: [-1] }).success).toBe(false);
    expect(quickChoicesSchema.safeParse({ ...base, variant: 1.5 }).success).toBe(false);
  });
});

describe("buildQuickWorkout: every focus × time × place × level", () => {
  const places: { name: string; place: QuickChoices["place"]; items: EquipmentItem[] }[] = [
    { name: "big gym", place: "mine", items: [...EQUIPMENT_ITEMS] },
    { name: "small gym", place: "mine", items: defaultsForPlace("small_gym") },
    { name: "home gym", place: "mine", items: defaultsForPlace("home_gym") },
    { name: "bodyweight (this session)", place: "bodyweight", items: [...EQUIPMENT_ITEMS] },
  ];
  const focusChoices: Partial<QuickChoices>[] = [
    ...QUICK_FOCUSES.filter((f) => f !== "muscles").map((focus) => ({ focus })),
    ...QUICK_MUSCLES.map((m) => ({ focus: "muscles" as const, muscles: [m] })),
    { focus: "muscles", muscles: ["chest", "back", "arms"] },
    { focus: "muscles", muscles: [...QUICK_MUSCLES] },
  ];

  for (const level of LEVELS) {
    for (const p of places) {
      it(`${level}, ${p.name}: valid sessions`, () => {
        for (const fc of focusChoices) {
          for (const minutes of QUICK_MINUTES) {
            const w = buildQuickWorkout(choices({ ...fc, minutes, place: p.place }), ctx({ level, items: p.items }));
            const have = p.place === "bodyweight" ? [] : p.items;
            const label = `${JSON.stringify(fc)} ${minutes}`;
            // never empty for a gym; bodyweight may come up short but is honest about it
            if (p.place === "mine") expect(w.exercises.length, label).toBeGreaterThanOrEqual(2);
            expect(w.exercises.length, label).toBeLessThanOrEqual(w.wanted);
            if (!w.short) expect(w.exercises.length, label).toBeGreaterThanOrEqual(2);
            // no repeats, all doable, allowed for the level, real rep ranges
            expect(new Set(slugs(w)).size, label).toBe(w.exercises.length);
            for (const e of w.exercises) {
              const ex = EXERCISES_BY_SLUG.get(e.slug)!;
              expect(canDo(ex, have), `${label} ${e.slug}`).toBe(true);
              expect(["beginner", "intermediate", "advanced"].indexOf(ex.level) <= LEVELS.indexOf(level as Level), `${label} ${e.slug}`).toBe(true);
              expect(e.sets).toBeGreaterThanOrEqual(2);
              expect(e.repMin).toBeLessThanOrEqual(e.repMax);
            }
            // fits the time (a few minutes over at most) and the title fits workout_logs.name (1–40)
            expect(w.minutes, label).toBeLessThanOrEqual(minutes + 3);
            expect(w.title.length, label).toBeLessThanOrEqual(40);
            expect(w.planned.map((x) => x.position)).toEqual(w.planned.map((_, i) => i + 1));
          }
        }
      });
    }
  }

  it("a big gym gets the number of exercises the time asks for", () => {
    for (const focus of ["full_body", "upper", "lower", "push", "pull"] as const) {
      expect(buildQuickWorkout(choices({ focus, minutes: 60 }), ctx()).exercises).toHaveLength(6);
      expect(buildQuickWorkout(choices({ focus, minutes: 90 }), ctx()).exercises).toHaveLength(8);
      expect(buildQuickWorkout(choices({ focus, minutes: 60 }), ctx()).short).toBe(false);
    }
  });

  it("20 minutes is trimmed to fit (two exercises of two sets is the floor)", () => {
    const w = buildQuickWorkout(choices({ minutes: 20 }), ctx());
    expect(w.minutes).toBeLessThanOrEqual(23);
    expect(w.exercises.length).toBeGreaterThanOrEqual(2);
    expect(w.minutes).toBe(estimateSessionMinutes(w.exercises));
  });

  it("bodyweight Pull has little that fits: says so instead of adding moves you can't do", () => {
    const w = buildQuickWorkout(choices({ focus: "pull", place: "bodyweight" }), ctx({ level: "beginner" }));
    expect(w.short).toBe(true);
    for (const e of w.exercises) expect(canDo(EXERCISES_BY_SLUG.get(e.slug)!, [])).toBe(true);
  });
});

describe("buildQuickWorkout: rules", () => {
  it("is deterministic per variant, and Shuffle (next variant) changes the picks", () => {
    const a = buildQuickWorkout(choices({ focus: "full_body", minutes: 60 }), ctx());
    expect(buildQuickWorkout(choices({ focus: "full_body", minutes: 60 }), ctx())).toEqual(a);
    const b = buildQuickWorkout(choices({ focus: "full_body", minutes: 60, variant: 1 }), ctx());
    expect(slugs(b)).not.toEqual(slugs(a));
    expect(buildQuickWorkout(choices({ focus: "full_body", minutes: 60, variant: 1 }), ctx())).toEqual(b);
  });

  it("variant 0 starts like the plan builder (same pattern order and preferred lift)", () => {
    const w = buildQuickWorkout(choices({ focus: "upper", minutes: 60 }), ctx());
    expect(w.exercises.map((e) => e.pattern)).toEqual(["horizontal_push", "horizontal_pull", "vertical_push", "vertical_pull", "lateral_delt", "biceps"]);
    expect(w.exercises[0].slug).toBe("barbell-bench-press");
  });

  it("a swap changes only that slot's exercise", () => {
    const a = buildQuickWorkout(choices({ focus: "upper", minutes: 60 }), ctx());
    const slot = a.exercises[2].slot;
    const swaps: number[] = [];
    swaps[slot] = 1;
    const b = buildQuickWorkout(choices({ focus: "upper", minutes: 60, swaps: Array.from(swaps, (x) => x ?? 0) }), ctx());
    expect(b.exercises[2].slug).not.toBe(a.exercises[2].slug);
    expect(b.exercises[2].pattern).toBe(a.exercises[2].pattern);
    expect(b.exercises.filter((_, i) => i !== 2).map((e) => e.slug)).toEqual(a.exercises.filter((_, i) => i !== 2).map((e) => e.slug));
  });

  it("a swap gives a new exercise even where a pattern repeats (Push, Pull, muscle picks), other rows unchanged", () => {
    const cases: Partial<QuickChoices>[] = [{ focus: "push" }, { focus: "pull" }, { focus: "muscles", muscles: ["arms"] }, { focus: "muscles", muscles: ["abs"] }];
    for (const c of cases) {
      for (const variant of [0, 3]) {
        const base = buildQuickWorkout(choices({ ...c, minutes: 60, variant }), ctx());
        for (const [i, e] of base.exercises.entries()) {
          if (!e.canSwap) continue;
          const swaps = Array.from({ length: e.slot + 1 }, (_, k) => (k === e.slot ? 1 : 0));
          const swapped = buildQuickWorkout(choices({ ...c, minutes: 60, variant, swaps }), ctx());
          const label = `${JSON.stringify(c)} v${variant} slot ${e.slot}`;
          expect(slugs(base), label).not.toContain(swapped.exercises[i].slug);
          expect(swapped.exercises[i].slot, label).toBe(e.slot);
          expect(swapped.exercises.filter((_, k) => k !== i).map((x) => x.slug), label).toEqual(base.exercises.filter((_, k) => k !== i).map((x) => x.slug));
          // a second tap moves on again
          const twice = buildQuickWorkout(choices({ ...c, minutes: 60, variant, swaps: swaps.map((x) => x * 2) }), ctx());
          if (swapped.exercises[i].canSwap) expect(twice.exercises[i].slug, label).not.toBe(swapped.exercises[i].slug);
        }
      }
    }
  });

  it("leaves out avoided exercises", () => {
    const a = buildQuickWorkout(choices({ focus: "upper", minutes: 60 }), ctx());
    const avoid = slugs(a).slice(0, 3);
    const b = buildQuickWorkout(choices({ focus: "upper", minutes: 60 }), ctx({ avoid }));
    for (const s of avoid) expect(slugs(b)).not.toContain(s);
    expect(b.exercises).toHaveLength(6);
  });

  it("respects equipment: a home gym never gets machines or cables", () => {
    const items = defaultsForPlace("home_gym");
    for (const focus of QUICK_FOCUSES.filter((f) => f !== "muscles")) {
      const w = buildQuickWorkout(choices({ focus, minutes: 90 }), ctx({ items }));
      for (const e of w.exercises) expect(["machine", "cable", "smith_machine"]).not.toContain(EXERCISES_BY_SLUG.get(e.slug)!.equipment);
    }
  });

  it("skips muscles that are still recovering when there is another option, and says so", () => {
    const fresh = buildQuickWorkout(choices({ focus: "full_body", minutes: 45 }), ctx());
    expect(fresh.exercises[0].pattern).toBe("squat");
    const w = buildQuickWorkout(choices({ focus: "full_body", minutes: 45 }), ctx({ notReady: ["quads"] }));
    expect(w.exercises.map((e) => e.primaryMuscle)).not.toContain("quads");
    expect(w.exercises).toHaveLength(fresh.exercises.length);
    expect(w.skippedRecovering).toEqual(["quads"]);
    expect(w.recoveringIncluded).toEqual([]);
  });

  it("keeps a recovering muscle when nothing else fits (you picked only that muscle), and says so", () => {
    const w = buildQuickWorkout(choices({ focus: "muscles", muscles: ["chest"], minutes: 30 }), ctx({ notReady: ["chest"] }));
    expect(w.exercises.length).toBeGreaterThanOrEqual(2);
    // Ready options for the slots (e.g. a press led by the shoulders) come first; the rest are chest moves, marked.
    expect(w.exercises.some((e) => e.recovering)).toBe(true);
    for (const e of w.exercises) expect(e.recovering).toBe(e.primaryMuscle === "chest");
    expect(w.recoveringIncluded).toEqual(["chest"]);
  });

  it("muscle picks build slots from the chosen muscles' patterns, taking turns", () => {
    expect(muscleSlots(["chest", "arms"]).slice(0, 4)).toEqual(["horizontal_push", "biceps", "chest_iso", "triceps"]);
    const w = buildQuickWorkout(choices({ focus: "muscles", muscles: ["arms"], minutes: 45 }), ctx());
    for (const e of w.exercises) expect(["biceps", "triceps"]).toContain(e.pattern);
    for (const m of QUICK_MUSCLES) expect(QUICK_MUSCLE_PATTERNS[m].length).toBeGreaterThan(0);
  });

  it("does nothing with the plan: no session, and planned rows carry the prescription", () => {
    const w = buildQuickWorkout(choices({ focus: "push", minutes: 45 }), ctx());
    expect(w.planned).toEqual(
      w.exercises.map((e, i) => ({ exercise_slug: e.slug, position: i + 1, sets: e.sets, rep_min: e.repMin, rep_max: e.repMax, rest_seconds: e.restSeconds })),
    );
  });

  it("adds a cardio finisher you can do, after the lifts, and counts its minutes", () => {
    const w = buildQuickWorkout(choices({ focus: "upper", minutes: 45, finisher: { type: "running", minutes: 10 } }), ctx());
    expect(w.finisher).toMatchObject({ slug: "treadmill-run", minutes: 10 });
    expect(w.planned.at(-1)).toMatchObject({ exercise_slug: "treadmill-run", sets: 1, rest_seconds: 0, position: w.exercises.length + 1 });
    expect(w.totalMinutes).toBe(w.minutes + 10);

    const bw = buildQuickWorkout(choices({ focus: "upper", minutes: 45, place: "bodyweight", finisher: { type: "running", minutes: 10 } }), ctx());
    expect(bw.finisher?.slug).toBe("outdoor-run");
    const none = buildQuickWorkout(choices({ focus: "upper", minutes: 45, place: "bodyweight", finisher: { type: "rowing", minutes: 10 } }), ctx());
    expect(none.finisher).toBeNull();
    expect(none.finisherUnavailable).toBe(true);
  });

  it("every finisher type maps to library cardio exercises", () => {
    for (const t of FINISHER_TYPES) {
      expect(FINISHER_SLUGS[t].length).toBeGreaterThan(0);
      for (const s of FINISHER_SLUGS[t]) expect(EXERCISES_BY_SLUG.get(s)?.pattern).toBe("cardio");
    }
  });

  it("titles: focus and minutes, muscle names while they fit", () => {
    expect(quickTitle(choices({ focus: "upper", minutes: 45 }))).toBe("Quick · Upper · 45 min");
    expect(quickTitle(choices({ focus: "muscles", muscles: ["chest", "arms"], minutes: 30 }))).toBe("Quick · Chest, Arms · 30 min");
    expect(quickTitle(choices({ focus: "muscles", muscles: [...QUICK_MUSCLES], minutes: 90 }))).toBe("Quick · 7 muscle groups · 90 min");
  });
});

describe("quickPreview", () => {
  it("names, sets × reps, timed work as sets, and recovery notes in words", () => {
    const w = buildQuickWorkout(choices({ focus: "full_body", minutes: 45, finisher: { type: "cycling", minutes: 5 } }), ctx({ notReady: ["quads"] }));
    const p = quickPreview(w);
    expect(p.exercises[0]).toEqual({ slot: w.exercises[0].slot, name: w.exercises[0].name, detail: `${w.exercises[0].sets} × ${w.exercises[0].repMin}–${w.exercises[0].repMax}`, recovering: false, canSwap: true });
    expect(p.skippedRecovering).toEqual(["Quads"]);
    expect(p.finisher).toEqual({ name: "Stationary Bike", minutes: 5 });
    const core = quickPreview(buildQuickWorkout(choices({ focus: "muscles", muscles: ["abs"], minutes: 30 }), ctx()));
    expect(core.exercises.find((e) => e.name === "Plank")?.detail).toMatch(/^\d sets$/);
  });
});

describe("withFinisherTarget", () => {
  it("asks for the chosen minutes (no distance), keeps other rows as they are", () => {
    const rows = [
      { exercise_slug: "push-up", targets: [{ setNumber: 1, weightKg: null, reps: 10 }] },
      { exercise_slug: "treadmill-run", targets: [{ setNumber: 1, weightKg: null, reps: null, distanceM: 2000, durationSeconds: null }] },
    ];
    const out = withFinisherTarget(rows, { slug: "treadmill-run", minutes: 10 });
    expect(out[0]).toBe(rows[0]);
    expect(out[1].targets).toEqual([{ setNumber: 1, weightKg: null, reps: null, distanceM: null, durationSeconds: 600 }]);
    expect(out[1]).toMatchObject({ target_reason: "finisher", target_note: "Cardio finisher: about 10 minutes at a pace you can keep." });
  });
});
