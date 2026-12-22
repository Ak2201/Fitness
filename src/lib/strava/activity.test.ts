import { describe, expect, it } from "vitest";
import { activityTypeFor, buildWorkoutActivity, localWallClock, mapStravaActivity, planImport, STRAVA_PENDING } from "./activity";
import type { StravaActivity } from "./api";

const exercises = [
  { name: "Bench press", detail: "3 sets", best: "80 kg × 8" },
  { name: "Plank", detail: "2 sets", best: null },
];

describe("localWallClock", () => {
  it("writes the instant as local time in the user's zone, without an offset", () => {
    expect(localWallClock("2026-12-22T02:00:00Z", "Asia/Kolkata")).toBe("2026-12-22T07:30:00");
    expect(localWallClock("2026-12-22T02:00:00Z", undefined)).toBe("2026-12-22T02:00:00");
    expect(localWallClock("2026-12-22T23:30:00Z", "America/New_York")).toBe("2026-12-22T18:30:00");
    expect(localWallClock("not a date", "UTC")).toBeNull();
  });
});

describe("buildWorkoutActivity", () => {
  const input = { name: "Push day", startedAt: "2026-12-22T02:00:00Z", elapsedSeconds: 3725, exercises };

  it("makes a weight-training activity with the name, local start, time and a short list of exercises", () => {
    const a = buildWorkoutActivity(input, "Asia/Kolkata")!;
    expect(a).toMatchObject({ name: "Push day", sport_type: "WeightTraining", start_date_local: "2026-12-22T07:30:00", elapsed_time: 3725 });
    expect(a.description.split("\n")).toEqual(["Bench press: 3 sets, best 80 kg × 8", "Plank: 2 sets", "", "Logged with FitPlan"]);
  });

  it("keeps the description short and never mentions body weight or food", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ name: `Exercise ${i + 1}`, detail: "3 sets", best: "10 reps" }));
    const a = buildWorkoutActivity({ ...input, exercises: many }, "UTC")!;
    const lines = a.description.split("\n");
    expect(lines).toContain("+ 10 more");
    expect(lines.filter((l) => l.startsWith("Exercise"))).toHaveLength(20);
    expect(a.description.length).toBeLessThan(2000);
    expect(a.description).not.toMatch(/body ?weight|kcal|calorie|food/i);
  });

  it("falls back to 'Workout' for a blank name and refuses impossible times", () => {
    expect(buildWorkoutActivity({ ...input, name: "  " }, "UTC")!.name).toBe("Workout");
    expect(buildWorkoutActivity({ ...input, elapsedSeconds: 0 }, "UTC")).toBeNull();
    expect(buildWorkoutActivity({ ...input, elapsedSeconds: 90_000 }, "UTC")).toBeNull();
    expect(buildWorkoutActivity({ ...input, startedAt: "x" }, "UTC")).toBeNull();
  });

  it("uses a pending marker that can never be a real Strava id", () => {
    expect(STRAVA_PENDING).toBeLessThan(1);
  });
});

const summary = (over: Partial<StravaActivity> = {}): StravaActivity => ({
  id: 9001,
  name: "Morning run",
  sport_type: "Run",
  type: "Run",
  start_date: "2026-12-20T00:45:00Z",
  start_date_local: "2026-12-20T06:15:00Z",
  elapsed_time: 2000,
  moving_time: 1800,
  ...over,
});

describe("activityTypeFor", () => {
  it("maps Strava sport types onto ours", () => {
    expect(activityTypeFor("Run")).toBe("running");
    expect(activityTypeFor("TrailRun")).toBe("running");
    expect(activityTypeFor("VirtualRide")).toBe("cycling");
    expect(activityTypeFor("Walk")).toBe("walking");
    expect(activityTypeFor("Hike")).toBe("walking");
    expect(activityTypeFor("Swim")).toBe("swimming");
    expect(activityTypeFor("Rowing")).toBe("rowing");
    expect(activityTypeFor("Elliptical")).toBe("elliptical");
    expect(activityTypeFor("HighIntensityIntervalTraining")).toBe("hiit");
    expect(activityTypeFor("Badminton")).toBe("badminton");
    expect(activityTypeFor("WeightTraining")).toBe("strength");
    expect(activityTypeFor("Yoga")).toBe("yoga");
    expect(activityTypeFor("Kitesurf")).toBe("other");
    expect(activityTypeFor(undefined)).toBe("other");
  });
});

describe("mapStravaActivity", () => {
  it("uses Strava's calories when given", () => {
    const row = mapStravaActivity(summary({ calories: 412.36 }), 70)!;
    expect(row).toEqual({
      performed_on: "2026-12-20",
      started_at: "2026-12-20T00:45:00Z",
      type: "running",
      name: "Morning run",
      duration_min: 30,
      calories: 412.4,
      calories_estimated: false,
      met: null,
      source: "strava",
      external_id: "strava-9001",
    });
  });

  it("estimates calories with the MET table otherwise (moderate effort)", () => {
    const row = mapStravaActivity(summary(), 70)!;
    // running moderate 9.3 MET: (9.3 - 1) × 70 × 0.5 h
    expect(row).toMatchObject({ calories: 291, calories_estimated: true, met: 9.3 });
    expect(mapStravaActivity(summary(), null)).toMatchObject({ calories: 0, calories_estimated: true });
  });

  it("takes the local date as written (Strava marks local times with Z), and uses elapsed time without moving time", () => {
    expect(mapStravaActivity(summary({ start_date_local: "2026-12-21T00:30:00Z", moving_time: undefined }), 70)).toMatchObject({ performed_on: "2026-12-21", duration_min: 33.3 });
  });

  it("skips rows the activity table can't hold, and trims long names", () => {
    expect(mapStravaActivity(summary({ moving_time: 0, elapsed_time: 0 }), 70)).toBeNull();
    expect(mapStravaActivity(summary({ moving_time: 90_000 }), 70)).toBeNull();
    expect(mapStravaActivity(summary({ calories: 6000 }), 70)).toBeNull();
    expect(mapStravaActivity(summary({ start_date_local: "garbage" }), 70)).toBeNull();
    expect(mapStravaActivity(summary({ name: "x".repeat(80) }), 70)!.name).toHaveLength(60);
    expect(mapStravaActivity(summary({ name: "   " }), 70)!.name).toBeNull();
  });
});

describe("planImport", () => {
  it("adds new activities, skips ones already imported, ones this app uploaded, and ones it can't store", () => {
    const list = [summary({ id: 1 }), summary({ id: 2 }), summary({ id: 3, sport_type: "WeightTraining" }), summary({ id: 4, elapsed_time: 0, moving_time: 0 }), summary({ id: 1 })];
    const plan = planImport(list, { known: new Set(["strava-2"]), uploaded: new Set([3]), weightKg: 70 });
    expect(plan.rows.map((r) => r.external_id)).toEqual(["strava-1"]);
    expect(plan.skipped).toEqual({ duplicate: 2, ours: 1, invalid: 1 });
  });
});
