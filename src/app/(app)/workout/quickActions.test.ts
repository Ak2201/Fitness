import { beforeEach, describe, expect, it, vi } from "vitest";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { buildQuickWorkout } from "@/lib/training/quick";
import { quickChoicesSchema } from "@/lib/training/quickChoices";
import { workoutExerciseRows } from "@/lib/workouts/start";
import { DEFAULT_WORKOUT_SETTINGS, type WorkoutSettings } from "@/lib/workouts/settings";

type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null };
let settings: WorkoutSettings = DEFAULT_WORKOUT_SETTINGS;

function fakeSupabase() {
  return {
    from(table: string) {
      const op: Op = { table, calls: [] };
      ops.push(op);
      const b: Record<string, unknown> = new Proxy(
        {},
        {
          get(_, m: string) {
            if (m === "then") return (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...respond(op) });
            return (...args: unknown[]) => {
              op.calls.push([m, args]);
              return b;
            };
          },
        },
      );
      return b;
    },
  };
}

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeSupabase(), userId: "user-1" }) }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2027-01-26" }));
vi.mock("@/lib/workouts/recoveryQueries", () => ({ getRecoverySets: async () => [] }));
vi.mock("@/lib/workouts/settingsQueries", () => ({ getWorkoutSettings: async () => settings }));
// Targets as the planner gives them with no history (first time: no weight).
vi.mock("@/lib/workouts/begin.server", () => ({
  rowsFor: async (_s: unknown, _u: unknown, planned: Parameters<typeof workoutExerciseRows>[0]["planned"]) =>
    workoutExerciseRows({ planned, rule: null, isDeload: false, history: new Map(), prefs: new Map(), info: (slug) => EXERCISES_BY_SLUG.get(slug) ?? null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));

const actions = await import("./quickActions");

const call = (op: Op | undefined, m: string) => op?.calls.find(([x]) => x === m)?.[1];
const find = (table: string, m: string) => ops.find((o) => o.table === table && call(o, m));
const WORKOUT = "22222222-2222-4222-8222-222222222222";
const ctx = { level: "intermediate" as const, items: DEFAULT_WORKOUT_SETTINGS.equipment.items, avoid: [], notReady: [] };

async function redirectOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    return (e as { url?: string }).url ?? null;
  }
}

beforeEach(() => {
  ops.length = 0;
  settings = DEFAULT_WORKOUT_SETTINGS;
  respond = (op) => {
    if (op.table === "profiles") return { data: { experience_level: "intermediate" } };
    if (op.table === "workout_logs" && call(op, "insert")) return { data: { id: WORKOUT } };
    return {};
  };
});

describe("previewQuickWorkout", () => {
  it("rejects bad choices without touching the database", async () => {
    expect(await actions.previewQuickWorkout({ focus: "upper", minutes: 40, place: "mine" })).toMatchObject({ ok: false });
    expect(await actions.previewQuickWorkout({ focus: "muscles", minutes: 45, place: "mine" })).toEqual({ ok: false, error: "Pick at least one muscle." });
    expect(ops).toHaveLength(0);
  });

  it("builds the preview on the server; exercises sent by the client are ignored", async () => {
    const r = await actions.previewQuickWorkout({ focus: "upper", minutes: 45, place: "mine", exercises: [{ name: "Anything", sets: 99 }] });
    const expected = buildQuickWorkout(quickChoicesSchema.parse({ focus: "upper", minutes: 45, place: "mine" }), ctx);
    expect(r.ok && r.preview.exercises.map((e) => e.name)).toEqual(expected.exercises.map((e) => e.name));
    expect(ops.some((o) => call(o, "insert"))).toBe(false);
  });

  it("uses the saved equipment and avoid list", async () => {
    settings = { ...DEFAULT_WORKOUT_SETTINGS, equipment: { place: "home_gym", items: ["dumbbell"] }, avoidExercises: ["dumbbell-bench-press"] };
    const r = await actions.previewQuickWorkout({ focus: "push", minutes: 45, place: "mine" });
    const names = r.ok ? r.preview.exercises.map((e) => e.name) : [];
    expect(names).not.toContain("Dumbbell Bench Press");
    expect(names).not.toContain("Barbell Bench Press");
  });
});

describe("startQuickWorkout", () => {
  it("opens a workout with no session or routine, named for the choices, with server-built exercises and targets", async () => {
    const input = { focus: "upper", minutes: 45, place: "mine", variant: 2, finisher: { type: "running", minutes: 10 } };
    expect(await redirectOf(actions.startQuickWorkout(input))).toBe(`/workout/log/${WORKOUT}`);
    expect(call(find("workout_logs", "insert"), "insert")?.[0]).toEqual({
      session_id: null,
      routine_id: null,
      name: "Quick · Upper · 45 min",
      is_deload: false,
      performed_on: "2027-01-26",
    });
    const rows = call(find("workout_exercises", "insert"), "insert")?.[0] as { exercise_slug: string; workout_log_id: string; targets: unknown[] }[];
    const expected = buildQuickWorkout(quickChoicesSchema.parse(input), ctx);
    expect(rows.map((r) => r.exercise_slug)).toEqual(expected.planned.map((p) => p.exercise_slug));
    expect(rows.every((r) => r.workout_log_id === WORKOUT)).toBe(true);
    expect(rows.at(-1)).toMatchObject({ exercise_slug: "treadmill-run", targets: [{ setNumber: 1, durationSeconds: 600 }] });
    // The plan is never read, so its queue can't move.
    expect(ops.some((o) => o.table === "program_sessions" || o.table === "workout_programs")).toBe(false);
  });

  it("goes to the workout already in progress instead of opening another", async () => {
    respond = (op) => {
      if (op.table === "workout_logs" && call(op, "is")) return { data: { id: WORKOUT } };
      return {};
    };
    expect(await redirectOf(actions.startQuickWorkout({ focus: "lower", minutes: 30, place: "bodyweight" }))).toBe(`/workout/log/${WORKOUT}`);
    expect(find("workout_logs", "insert")).toBeUndefined();
  });

  it("rejects bad choices", async () => {
    expect(await actions.startQuickWorkout({ focus: "upper", minutes: 45, place: "gym" })).toMatchObject({ ok: false });
    expect(find("workout_logs", "insert")).toBeUndefined();
  });
});
