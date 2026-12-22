import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WORKOUT_SETTINGS } from "@/lib/workouts/settings";

/** setAvoidExercise with a fake Supabase: own row only, other settings kept, unknown exercises refused. */
type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let stored: Record<string, unknown> | null = null;
let customFound = false;
let updateError: { code: string } | null = null;

const fake = {
  from(table: string) {
    const op: Op = { table, calls: [] };
    ops.push(op);
    const b: Record<string, unknown> = {};
    for (const m of ["select", "update", "eq"]) {
      b[m] = (...args: unknown[]) => {
        op.calls.push([m, args]);
        return b;
      };
    }
    b.maybeSingle = async () =>
      table === "profiles" ? { data: { workout_settings: stored }, error: null } : { data: customFound ? { slug: "custom-abc" } : null, error: null };
    b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: updateError });
    return b;
  },
};
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fake, userId: "user-1" }) }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const logFailure = vi.fn();
vi.mock("@/lib/log", () => ({ logFailure: (...a: unknown[]) => logFailure(...a) }));

const { setAvoidExercise } = await import("./actions");

const update = () => ops.flatMap((o) => o.calls.filter(([m]) => m === "update").map(([, a]) => ({ table: o.table, value: a[0] as { workout_settings: Record<string, unknown> }, op: o })))[0];

beforeEach(() => {
  ops.length = 0;
  stored = null;
  customFound = false;
  updateError = null;
  revalidatePath.mockReset();
  logFailure.mockReset();
});

describe("setAvoidExercise", () => {
  it("adds a library exercise to the user's own row, keeping other settings", async () => {
    stored = { defaultRestSeconds: 120, avoidExercises: ["romanian-deadlift"] };
    const r = await setAvoidExercise({ slug: "barbell-back-squat", avoid: true });
    expect(r).toEqual({ ok: true, avoid: ["romanian-deadlift", "barbell-back-squat"] });
    const u = update();
    expect(u.table).toBe("profiles");
    expect(u.op.calls).toContainEqual(["eq", ["id", "user-1"]]);
    expect(u.value.workout_settings).toEqual({ ...DEFAULT_WORKOUT_SETTINGS, defaultRestSeconds: 120, avoidExercises: ["romanian-deadlift", "barbell-back-squat"] });
    expect(Object.keys(u.value)).toEqual(["workout_settings"]);
    expect(revalidatePath).toHaveBeenCalledWith("/workout", "layout");
  });

  it("removes one, even if it no longer exists", async () => {
    stored = { avoidExercises: ["custom-gone", "romanian-deadlift"] };
    expect(await setAvoidExercise({ slug: "custom-gone", avoid: false })).toEqual({ ok: true, avoid: ["romanian-deadlift"] });
  });

  it("checks a custom exercise belongs to the user before adding it", async () => {
    expect(await setAvoidExercise({ slug: "custom-abc", avoid: true })).toEqual({ ok: false, error: "Pick an exercise from the list." });
    expect(update()).toBeUndefined();
    const lookup = ops.find((o) => o.table === "exercises")!;
    expect(lookup.calls).toContainEqual(["eq", ["user_id", "user-1"]]);
    customFound = true;
    expect(await setAvoidExercise({ slug: "custom-abc", avoid: true })).toEqual({ ok: true, avoid: ["custom-abc"] });
  });

  it("refuses bad input without touching the database", async () => {
    for (const input of [null, "squat", { slug: "Bad Slug", avoid: true }, { slug: "romanian-deadlift" }, { slug: "romanian-deadlift", avoid: 1 }]) {
      expect((await setAvoidExercise(input)).ok).toBe(false);
    }
    expect(ops).toHaveLength(0);
  });

  it("refuses past the cap", async () => {
    stored = { avoidExercises: Array.from({ length: 50 }, (_, i) => `x-${i}`) };
    const r = await setAvoidExercise({ slug: "romanian-deadlift", avoid: true });
    expect(r).toEqual({ ok: false, error: "You can avoid up to 50 exercises." });
    expect(update()).toBeUndefined();
  });

  it("an update error gives a plain message and logs only through logFailure", async () => {
    updateError = { code: "42501" };
    expect(await setAvoidExercise({ slug: "romanian-deadlift", avoid: true })).toEqual({ ok: false, error: "Couldn't save that. Please try again." });
    expect(logFailure).toHaveBeenCalledWith("avoid-exercises", "save", updateError);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
