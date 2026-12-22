import { describe, expect, it } from "vitest";
import { normalizeShortcutWorkouts } from "@/lib/activity/shortcutSync";
import { estimateActivityKcal, STRENGTH_SESSION_MET } from "@/lib/activity/met";
import {
  DEFAULT_WEIGHT_KG,
  GYM_OVERLAP_MS,
  HEALTH_WORKOUT_TYPE,
  dropGymOverlaps,
  gymLookupWindow,
  overlapsGymSession,
  pickWeightKg,
  toHealthWorkouts,
} from "./healthSave";

const row = (id: string, startedAt: string, finishedAt: string, name = "Push") => ({ id, name, startedAt, finishedAt });
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("toHealthWorkouts", () => {
  it("shapes a pending workout for the Shortcut's Log Workout action, with an estimated energy", () => {
    const [w] = toHealthWorkouts([row(A, "2026-12-01T12:30:45.123+00:00", "2026-12-01T13:30:45.123+00:00")], 80);
    expect(w).toEqual({
      id: A,
      type: HEALTH_WORKOUT_TYPE,
      start: "2026-12-01T12:30:45Z",
      end: "2026-12-01T13:30:45Z",
      minutes: 60,
      kcal: estimateActivityKcal(STRENGTH_SESSION_MET, 80, 60),
      kcalEstimated: true,
    });
    expect(w.kcal).toBe(200); // (3.5 − 1) × 80 kg × 1 h
  });

  it("never sends the workout name or anything else not needed", () => {
    const [w] = toHealthWorkouts([row(A, "2026-12-01T12:00:00Z", "2026-12-01T12:45:00Z", "Secret name")], 80);
    expect(Object.keys(w).sort()).toEqual(["end", "id", "kcal", "kcalEstimated", "minutes", "start", "type"]);
    expect(JSON.stringify(w)).not.toContain("Secret");
  });

  it("uses the same 70 kg default as the database when there is no weight", () => {
    expect(DEFAULT_WEIGHT_KG).toBe(70);
    const [w] = toHealthWorkouts([row(A, "2026-12-01T12:00:00Z", "2026-12-01T13:00:00Z")], null);
    expect(w.kcal).toBe(estimateActivityKcal(STRENGTH_SESSION_MET, 70, 60));
  });

  it("always uses a strength type, so the Health sync's gym-session rule recognises it on the way back", () => {
    const out = toHealthWorkouts([row(A, "2026-12-01T06:00:00Z", "2026-12-01T06:20:00Z", "Treadmill run")], 70);
    expect(out[0].type).toBe("Traditional Strength Training");
  });

  it("rounds minutes to one decimal and skips rows with unreadable or impossible times", () => {
    const out = toHealthWorkouts(
      [
        row(A, "2026-12-01T12:00:00Z", "2026-12-01T12:42:20Z"),
        row(B, "nope", "2026-12-01T12:00:00Z"),
        row(B, "2026-12-01T12:00:00Z", "2026-12-01T11:00:00Z"),
        row(B, "2026-12-01T12:00:00Z", "2026-12-03T12:00:00Z"),
      ],
      70,
    );
    expect(out.map((w) => [w.id, w.minutes])).toEqual([[A, 42.3]]);
  });

  it("a workout under a minute still counts as one minute", () => {
    expect(toHealthWorkouts([row(A, "2026-12-01T12:00:00Z", "2026-12-01T12:00:20Z")], 70)[0].minutes).toBe(1);
  });
});

describe("pickWeightKg", () => {
  it("prefers the latest weigh-in in the app, then Health's weight, then nothing (70 kg default later)", () => {
    expect(pickWeightKg(82.5, 80)).toBe(82.5);
    expect(pickWeightKg(null, 80)).toBe(80);
    expect(pickWeightKg(undefined, undefined)).toBeNull();
    expect(toHealthWorkouts([row(A, "2026-12-01T12:00:00Z", "2026-12-01T13:00:00Z")], pickWeightKg(null, null))[0].kcal).toBe(
      estimateActivityKcal(STRENGTH_SESSION_MET, DEFAULT_WEIGHT_KG, 60),
    );
  });

  it("ignores impossible values instead of trusting them", () => {
    expect(pickWeightKg(0, 80)).toBe(80);
    expect(pickWeightKg(Number.NaN, 80)).toBe(80);
    expect(pickWeightKg(900, null)).toBeNull();
    expect(pickWeightKg(20, 24)).toBeNull();
  });
});

describe("overlapsGymSession / dropGymOverlaps", () => {
  const gym = ["2026-12-01T17:00:00Z"];
  it("a strength workout starting within 3 minutes of a gym session overlaps it", () => {
    expect(GYM_OVERLAP_MS).toBe(3 * 60_000);
    expect(overlapsGymSession("2026-12-01T17:03:00Z", gym)).toBe(true);
    expect(overlapsGymSession("2026-12-01T16:57:00Z", gym)).toBe(true);
    expect(overlapsGymSession("2026-12-01T17:03:01Z", gym)).toBe(false);
    expect(overlapsGymSession("bad", gym)).toBe(false);
  });

  it("drops only strength workouts at a gym session's time (whatever app saved them to Health)", () => {
    const w = (type: string, startedAt: string) => ({ type, startedAt });
    const kept = dropGymOverlaps([w("strength", "2026-12-01T17:00:30Z"), w("running", "2026-12-01T17:00:30Z"), w("strength", "2026-12-01T07:00:00Z")], gym);
    expect(kept).toEqual([w("running", "2026-12-01T17:00:30Z"), w("strength", "2026-12-01T07:00:00Z")]);
  });
});

describe("round trip: saved to Health, then read back by the FitPlan Sync", () => {
  it("comes back as a strength workout at the gym session's start, which the sync's 3-minute rule skips", () => {
    const started = "2026-12-01T12:30:45.123+00:00";
    const [saved] = toHealthWorkouts([row(A, started, "2026-12-01T13:30:00Z")], 80);
    // The Shortcut reads the workout back from Health and posts it as it does for any other workout.
    const { rows } = normalizeShortcutWorkouts([{ type: saved.type, start: saved.start, minutes: saved.minutes, kcal: saved.kcal }], "Asia/Kolkata");
    expect(rows[0].type).toBe("strength");
    expect(overlapsGymSession(rows[0].startedAt, [started])).toBe(true);
  });
});

describe("gymLookupWindow", () => {
  it("covers the batch's strength workouts with 3 minutes either side; none → no lookup", () => {
    const w = (type: string, startedAt: string) => ({ type, startedAt });
    expect(gymLookupWindow([w("running", "2026-12-01T06:00:00Z")])).toBeNull();
    expect(gymLookupWindow([w("strength", "2026-12-02T17:00:00Z"), w("running", "2026-11-01T06:00:00Z"), w("strength", "2026-12-01T07:00:00Z")])).toEqual({
      from: "2026-12-01T06:57:00.000Z",
      to: "2026-12-02T17:03:00.000Z",
    });
  });
});
