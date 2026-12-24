import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WORKOUT_SETTINGS } from "@/lib/workouts/settings";

/** saveWorkoutSettings with a fake Supabase: what reaches the update, and what is refused before it. */
type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let updateError: { code: string } | null = null;
let stored: Record<string, unknown> | null = null;
let hasPlan = true;

const fake = {
  from(table: string) {
    const op: Op = { table, calls: [] };
    ops.push(op);
    const b: Record<string, unknown> = {};
    for (const m of ["update", "eq", "select", "order", "limit"]) {
      b[m] = (...args: unknown[]) => {
        op.calls.push([m, args]);
        return b;
      };
    }
    b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: updateError });
    // The stored settings read (Phase 16: the avoid list is kept from the database).
    b.maybeSingle = async () =>
      table === "plans" ? { data: hasPlan ? { id: "plan-1" } : null, error: null } : { data: { workout_settings: stored }, error: null };
    return b;
  },
};
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fake, userId: "user-1" }) }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const logFailure = vi.fn();
vi.mock("@/lib/log", () => ({ logFailure: (...a: unknown[]) => logFailure(...a) }));

const { saveWorkoutSettings } = await import("./actions");

const updates = () => ops.filter((o) => o.calls.some(([m]) => m === "update"));
const payload = () => updates()[0]?.calls.find(([m]) => m === "update")?.[1][0] as { workout_settings: Record<string, unknown> } | undefined;
const valid = () => structuredClone(DEFAULT_WORKOUT_SETTINGS);

beforeEach(() => {
  ops.length = 0;
  updateError = null;
  stored = null;
  hasPlan = true;
  revalidatePath.mockReset();
  logFailure.mockReset();
});

describe("saveWorkoutSettings", () => {
  it("writes the whole settings object to the user's own profile row, extra keys dropped", async () => {
    const r = await saveWorkoutSettings({ ...valid(), defaultRestSeconds: 120, firstDayOfWeek: "sun", id: "user-2", user_id: "user-2", hacked: true });
    expect(r).toEqual({ ok: true });
    expect(updates()).toHaveLength(1);
    expect(updates()[0].table).toBe("profiles");
    expect(updates()[0].calls).toContainEqual(["eq", ["id", "user-1"]]);
    const s = payload()!.workout_settings;
    expect(s).toEqual({ ...DEFAULT_WORKOUT_SETTINGS, defaultRestSeconds: 120, firstDayOfWeek: "sun" });
    expect(Object.keys(payload()!)).toEqual(["workout_settings"]);
    expect(revalidatePath).toHaveBeenCalledWith("/workout", "layout");
  });

  it("keeps the stored avoid list (it's saved on its own screen), whatever the form sends", async () => {
    stored = { avoidExercises: ["barbell-back-squat"] };
    await saveWorkoutSettings({ ...valid(), avoidExercises: [] });
    expect(payload()!.workout_settings.avoidExercises).toEqual(["barbell-back-squat"]);
  });

  it("tidies plates (heaviest first, unique) and bars (unique, order kept) on the server", async () => {
    await saveWorkoutSettings({ ...valid(), plates: { kg: [5, 20, 5], lb: [45] }, bars: { kg: [15, 20, 15], lb: [45] } });
    expect(payload()!.workout_settings.plates).toEqual({ kg: [20, 5], lb: [45] });
    expect(payload()!.workout_settings.bars).toEqual({ kg: [15, 20], lb: [45] });
  });

  it("refuses bad values without touching the database", async () => {
    const bad = [
      { ...valid(), defaultRestSeconds: 601 },
      { ...valid(), defaultRestSeconds: -1 },
      { ...valid(), warmupSteps: [] },
      { ...valid(), warmupSteps: Array.from({ length: 7 }, () => ({ percent: 50, reps: 5 })) },
      { ...valid(), warmupSteps: [{ percent: 120, reps: 5 }] },
      { ...valid(), plates: { kg: [], lb: [45] } },
      { ...valid(), plates: { kg: [-5], lb: [45] } },
      { ...valid(), firstDayOfWeek: "wed" },
      { ...valid(), sound: "yes" },
      null,
      "settings",
    ];
    for (const input of bad) expect((await saveWorkoutSettings(input)).ok).toBe(false);
    expect(ops).toHaveLength(0);
    const r = await saveWorkoutSettings({ ...valid(), warmupSteps: [] });
    expect(r).toEqual({ ok: false, error: "Keep at least one warm-up step" });
  });

  it("an update error gives a plain message and logs only the error code path", async () => {
    updateError = { code: "42501" };
    expect(await saveWorkoutSettings(valid())).toEqual({ ok: false, error: "Couldn't save that. Please try again." });
    expect(logFailure).toHaveBeenCalledWith("workout-settings", "save", updateError);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  // Phase 19: My equipment
  it("saves where you train (items tidied) and offers a rebuild only when the items changed and there's a plan", async () => {
    const r = await saveWorkoutSettings({ ...valid(), equipment: { place: "home_gym", items: ["bench", "dumbbell", "bench"] } });
    expect(r).toEqual({ ok: true, offerRebuild: true });
    expect(payload()!.workout_settings.equipment).toEqual({ place: "home_gym", items: ["dumbbell", "bench"] });

    ops.length = 0;
    stored = { equipment: { place: "home_gym", items: ["dumbbell", "bench"] } };
    expect(await saveWorkoutSettings({ ...valid(), equipment: { place: "home_gym", items: ["bench", "dumbbell"] } })).toEqual({ ok: true });

    ops.length = 0;
    stored = null;
    hasPlan = false;
    expect(await saveWorkoutSettings({ ...valid(), equipment: { place: "bodyweight", items: [] } })).toEqual({ ok: true });
  });

  it("refuses unknown places or items", async () => {
    expect((await saveWorkoutSettings({ ...valid(), equipment: { place: "moon", items: [] } })).ok).toBe(false);
    expect((await saveWorkoutSettings({ ...valid(), equipment: { place: "big_gym", items: ["laser"] } })).ok).toBe(false);
    expect((await saveWorkoutSettings({ ...valid(), equipment: undefined })).ok).toBe(false);
    expect(ops).toHaveLength(0);
  });
});
